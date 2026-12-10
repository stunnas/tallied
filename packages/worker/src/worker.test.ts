import { describe, expect, test } from "bun:test";
import { checked, type Env, type Fetcher, handle, WORKER_VERSION } from "./worker.ts";

const ENV: Env = {
  CLIENT_ID: "Iv23liTalliedTest01",
  CLIENT_SECRET: "test".repeat(6),
  OWNER_ID: "4242",
  DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/",
  // Made-up values, built so no secret scanner mistakes them for real ones.
  STATE_KEY: "ab".repeat(32),
};
const WORKER = "https://tallied-sign-in.octo-cat.workers.dev";
const TOKEN = `ghu_${"Test".repeat(8)}`;

const get = (path: string, cookie?: string) =>
  new Request(`${WORKER}${path}`, cookie === undefined ? {} : { headers: { cookie } });

/** A GitHub that answers the token exchange and /user as told, and records every call. */
function github(userId: number, exchange: Record<string, unknown> = { access_token: TOKEN, expires_in: 28800 }) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init });
    if (url === "https://github.com/login/oauth/access_token") return Response.json(exchange);
    if (url === "https://api.github.com/user") return Response.json({ id: userId, login: "someone" });
    if (url.startsWith("https://api.github.com/applications/")) return new Response(null, { status: 204 });
    return new Response("unexpected", { status: 500 });
  };
  return { calls, fetcher };
}

/** Starts a sign-in: GitHub's address it sends the browser to, and the cookie it sets. */
async function startSignIn() {
  const response = await handle(get("/login"), ENV, github(4242).fetcher);
  const location = new URL(response.headers.get("location") ?? "");
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  return { response, location, cookie, state: location.searchParams.get("state") ?? "" };
}

describe("/login", () => {
  test("sends the browser to GitHub with a state, a PKCE challenge and this Worker's callback", async () => {
    const { response, location, cookie } = await startSignIn();
    expect(response.status).toBe(303);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe(ENV.CLIENT_ID);
    expect(location.searchParams.get("redirect_uri")).toBe(`${WORKER}/callback`);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(cookie).toStartWith("tallied_sign_in=");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly; Secure; SameSite=Lax");
  });

  test("never answers with anything cacheable or frameable", async () => {
    const { response } = await startSignIn();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });
});

describe("/callback", () => {
  test("gives the owner's token to the dashboard only, in the fragment, with PKCE's verifier sent to GitHub", async () => {
    const { cookie, state } = await startSignIn();
    const { calls, fetcher } = github(4242);
    const response = await handle(get(`/callback?code=abc&state=${state}`, cookie), ENV, fetcher);
    expect(response.status).toBe(303);
    const to = new URL(response.headers.get("location") ?? "");
    expect(to.origin + to.pathname).toBe(ENV.DASHBOARD_URL);
    expect(to.search).toBe("");
    const fragment = new URLSearchParams(to.hash.slice(1));
    expect(fragment.get("tallied-token")).toBe(TOKEN);
    expect(Number(fragment.get("expires"))).toBeGreaterThan(Date.now());
    const exchange = JSON.parse(String(calls[0]?.init?.body)) as Record<string, string>;
    expect(exchange.code_verifier).toMatch(/^[\w-]{64}$/);
    // The sign-in cookie is cleared once used.
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  test("never passes GitHub's refresh token on", async () => {
    const { cookie, state } = await startSignIn();
    const exchange = { access_token: TOKEN, expires_in: 28800, refresh_token: `ghr_${"Test".repeat(8)}` };
    const response = await handle(
      get(`/callback?code=abc&state=${state}`, cookie),
      ENV,
      github(4242, exchange).fetcher,
    );
    expect(response.headers.get("location")).not.toContain("ghr_");
  });

  test("refuses anyone but the owner, by numeric ID, and revokes the token they were given", async () => {
    const { cookie, state } = await startSignIn();
    const { calls, fetcher } = github(9999);
    const response = await handle(get(`/callback?code=abc&state=${state}`, cookie), ENV, fetcher);
    expect(response.status).toBe(403);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.text()).not.toContain(TOKEN);
    const revoke = calls.find((call) => call.init?.method === "DELETE");
    expect(revoke?.url).toBe(`https://api.github.com/applications/${ENV.CLIENT_ID}/token`);
    expect(JSON.parse(String(revoke?.init?.body))).toEqual({ access_token: TOKEN });
  });

  test("refuses a sign-in it didn't start: no cookie, a wrong state, or a cookie it didn't sign", async () => {
    const { cookie, state } = await startSignIn();
    const forged = cookie.replace(/\.[\w-]+$/, ".forgedsignature0000000000000000000000000000");
    for (const request of [
      get(`/callback?code=abc&state=${state}`),
      get(`/callback?code=abc&state=${state}x`, cookie),
      get(`/callback?code=abc&state=${state}`, forged),
      get(`/callback?state=${state}`, cookie),
    ]) {
      const { calls, fetcher } = github(4242);
      const response = await handle(request, ENV, fetcher);
      expect(response.status).toBe(400);
      expect(calls).toEqual([]);
    }
  });

  test("fails closed, with no token, when GitHub fails or answers oddly", async () => {
    const { cookie, state } = await startSignIn();
    const failing: Fetcher = async () => new Response("down", { status: 502 });
    const odd = github(4242, { error: "bad_verification_code" }).fetcher;
    for (const fetcher of [failing, odd]) {
      const response = await handle(get(`/callback?code=abc&state=${state}`, cookie), ENV, fetcher);
      expect(response.status).toBe(500);
      expect(response.headers.get("location")).toBeNull();
    }
  });
});

describe("the rest", () => {
  test("/version reports the Worker's version, readable from the dashboard", async () => {
    const response = await handle(get("/version"), ENV, github(4242).fetcher);
    expect(await response.json()).toEqual({ version: WORKER_VERSION });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("anything else is refused, and so is any method but GET", async () => {
    expect((await handle(get("/"), ENV, github(4242).fetcher)).status).toBe(404);
    const post = new Request(`${WORKER}/login`, { method: "POST" });
    expect((await handle(post, ENV, github(4242).fetcher)).status).toBe(405);
  });

  test("a Worker set up wrong refuses every request rather than guessing", async () => {
    for (const env of [
      { ...ENV, OWNER_ID: "octo-cat" },
      { ...ENV, DASHBOARD_URL: "http://octo-cat.github.io/stats/dashboard/" },
      { ...ENV, DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/#x" },
      { ...ENV, STATE_KEY: "short" },
      { ...ENV, CLIENT_SECRET: "" },
    ]) {
      expect(() => checked(env)).toThrow();
      expect((await handle(get("/login"), env, github(4242).fetcher)).status).toBe(500);
    }
  });
});
