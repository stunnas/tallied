import { afterEach, beforeEach, describe, expect, type Mock, setSystemTime, spyOn, test } from "bun:test";
import { configFrom, type Env, type Fetcher, handle, TOKEN_MAX_SECONDS, WORKER_VERSION } from "./worker.ts";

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
const REVOKE = `https://api.github.com/applications/${ENV.CLIENT_ID}/token`;

// The dashboard's one-time code, as it makes it: 32 bytes, base64url.
const NONCE = "N0nce".repeat(9).slice(0, 43);

const get = (path: string, cookie?: string) =>
  new Request(`${WORKER}${path}`, cookie === undefined ? {} : { headers: { cookie } });

/** What the Worker logs: each run's console.error, watched so a test can say nothing secret or raw reached it. */
let logged: Mock<typeof console.error>;
beforeEach(() => {
  logged = spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  setSystemTime();
  logged.mockRestore();
});

/** Everything logged, as text. It never holds a token or a raw error's message. */
const logText = () => logged.mock.calls.flat().map(String).join("\n");
const expectCleanLog = () => {
  expect(logText()).not.toContain(TOKEN);
  expect(logText()).not.toContain("connection dropped");
};

interface GitHub {
  /** What /user answers: the user's ID, or a status to fail with. */
  readonly user?: number | string | { readonly status: number };
  readonly exchange?: Record<string, unknown>;
  /** How the revoke call answers: a status, or "throw". */
  readonly revoke?: number | "throw";
  /** Whether /user throws, as a dropped connection does. */
  readonly userThrows?: boolean;
}

/** A GitHub that answers the token exchange, /user and the revoke as told, and records every call. */
function github({
  user = 4242,
  exchange = { access_token: TOKEN, expires_in: 28800 },
  revoke = 204,
  userThrows = false,
}: GitHub = {}) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init });
    if (url === "https://github.com/login/oauth/access_token") return Response.json(exchange);
    if (url === "https://api.github.com/user") {
      if (userThrows) throw new Error("connection dropped");
      return typeof user === "object" ? new Response("down", user) : Response.json({ id: user, login: "someone" });
    }
    if (url === REVOKE) {
      if (revoke === "throw") throw new Error("connection dropped");
      return new Response(null, { status: revoke });
    }
    return new Response("unexpected", { status: 500 });
  };
  const revoked = () => calls.filter((call) => call.url === REVOKE && call.init?.method === "DELETE");
  return { calls, fetcher, revoked };
}

/** Starts a sign-in: GitHub's address it sends the browser to, and the cookie it sets. */
async function startSignIn() {
  const response = await handle(get(`/login?nonce=${NONCE}`), ENV, github().fetcher);
  const location = new URL(response.headers.get("location") ?? "");
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  return { response, location, cookie, state: location.searchParams.get("state") ?? "" };
}

/** Starts a sign-in, then answers its callback with the given GitHub. */
async function signIn(gh: ReturnType<typeof github>) {
  const { cookie, state, location } = await startSignIn();
  const response = await handle(get(`/callback?code=abc&state=${state}`, cookie), ENV, gh.fetcher);
  return { response, location };
}

/** The sign-in a refusal leaves: no token anywhere, and the sign-in cookie cleared. */
async function expectNoToken(response: Response) {
  expect(response.headers.get("location")).toBeNull();
  expect(await response.text()).not.toContain(TOKEN);
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(response.headers.get("cache-control")).toBe("no-store");
}

describe("/login", () => {
  test("sends the browser to GitHub with a state, a PKCE challenge and this Worker's callback", async () => {
    const { response, location, cookie } = await startSignIn();
    expect(response.status).toBe(303);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe(ENV.CLIENT_ID);
    expect(location.searchParams.get("redirect_uri")).toBe(`${WORKER}/callback`);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(cookie).toStartWith("tallied_sign_in=");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=600; Path=/callback; HttpOnly; Secure; SameSite=Lax");
  });

  test("refuses a /login without a nonce in the form the dashboard makes", async () => {
    for (const ok of ["a".repeat(22), "a".repeat(64)]) {
      expect([ok.length, (await handle(get(`/login?nonce=${ok}`), ENV, github().fetcher)).status]).toEqual([
        ok.length,
        303,
      ]);
    }
    for (const path of [
      `/login?nonce=${"a".repeat(21)}`,
      "/login",
      "/login?nonce=",
      "/login?nonce=short",
      `/login?nonce=${NONCE}.x`,
      `/login?nonce=${"a".repeat(65)}`,
    ]) {
      const response = await handle(get(path), ENV, github().fetcher);
      expect([path, response.status]).toEqual([path, 400]);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  test("never answers with anything cacheable or frameable", async () => {
    const { response } = await startSignIn();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });
});

describe("/callback", () => {
  test("gives the owner's token to the dashboard only, in the fragment, and revokes nothing", async () => {
    const gh = github();
    const { response } = await signIn(gh);
    expect(response.status).toBe(303);
    const to = new URL(response.headers.get("location") ?? "");
    expect(to.origin + to.pathname).toBe(ENV.DASHBOARD_URL);
    expect(to.search).toBe("");
    const fragment = new URLSearchParams(to.hash.slice(1));
    expect(fragment.get("tallied-token")).toBe(TOKEN);
    // The dashboard's nonce comes back with it, from the cookie it was signed into, so the dashboard can match it.
    expect(fragment.get("nonce")).toBe(NONCE);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(gh.revoked()).toEqual([]);
    const exchange = JSON.parse(String(gh.calls[0]?.init?.body)) as Record<string, string>;
    expect([exchange.client_id, exchange.client_secret, exchange.code, exchange.redirect_uri]).toEqual([
      ENV.CLIENT_ID,
      ENV.CLIENT_SECRET,
      "abc",
      `${WORKER}/callback`,
    ]);
  });

  test("sends GitHub the PKCE verifier that matches the challenge it gave at /login", async () => {
    const gh = github();
    const { location } = await signIn(gh);
    const verifier = (JSON.parse(String(gh.calls[0]?.init?.body)) as { code_verifier: string }).code_verifier;
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    expect(location.searchParams.get("code_challenge")).toBe(Buffer.from(hash).toString("base64url"));
  });

  test("caps how long the token is said to last at 8 hours", async () => {
    const before = Date.now();
    const { response } = await signIn(github({ exchange: { access_token: TOKEN, expires_in: 10 ** 7 } }));
    const fragment = new URLSearchParams(new URL(response.headers.get("location") ?? "").hash.slice(1));
    const expires = Number(fragment.get("expires"));
    // GitHub's user tokens last 8 hours: the cap is that, from both sides.
    expect(TOKEN_MAX_SECONDS).toBe(8 * 3600);
    expect(expires).toBeGreaterThanOrEqual(before + 8 * 3600 * 1000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 8 * 3600 * 1000);
  });

  test("passes on a shorter lifetime as it is", async () => {
    const before = Date.now();
    const { response } = await signIn(github({ exchange: { access_token: TOKEN, expires_in: 3600 } }));
    const fragment = new URLSearchParams(new URL(response.headers.get("location") ?? "").hash.slice(1));
    const expires = Number(fragment.get("expires"));
    expect(expires).toBeGreaterThanOrEqual(before + 3600 * 1000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 3600 * 1000);
  });

  test("refuses and revokes a token GitHub issued without a usable expiry", async () => {
    for (const expires_in of [undefined, 0, -1, "28800"]) {
      const gh = github({ exchange: { access_token: TOKEN, expires_in } });
      const { response } = await signIn(gh);
      expect([expires_in, response.status]).toEqual([expires_in, 500]);
      await expectNoToken(response);
      expect(gh.revoked().length).toBe(1);
    }
  });

  test("refuses and revokes a token in a form GitHub doesn't use", async () => {
    const odd = "not a token!";
    const gh = github({ exchange: { access_token: odd, expires_in: 28800 } });
    const { response } = await signIn(gh);
    expect(response.status).toBe(500);
    await expectNoToken(response);
    expect(gh.revoked().map((call) => JSON.parse(String(call.init?.body)))).toEqual([{ access_token: odd }]);
    expect(logText()).not.toContain(odd);
  });

  test("keeps GitHub's error text out of the log unless it's a short error code", async () => {
    const { response } = await signIn(github({ exchange: { error: `Bad <x> ${TOKEN}` } }));
    expect(response.status).toBe(500);
    expect(logged.mock.calls.flat()).toEqual(["GitHub returned no token"]);
    expectCleanLog();
  });

  test("never passes GitHub's refresh token on", async () => {
    const exchange = { access_token: TOKEN, expires_in: 28800, refresh_token: `ghr_${"Test".repeat(8)}` };
    const { response } = await signIn(github({ exchange }));
    expect(response.headers.get("location")).not.toContain("ghr_");
  });

  test("refuses anyone but the owner, by numeric ID, and asks GitHub to revoke their token", async () => {
    for (const user of [9999, "4242"]) {
      const gh = github({ user });
      const { response } = await signIn(gh);
      expect(response.status).toBe(403);
      await expectNoToken(response);
      expect(gh.revoked().map((call) => JSON.parse(String(call.init?.body)))).toEqual([{ access_token: TOKEN }]);
      const auth = new Headers(gh.revoked()[0]?.init?.headers).get("authorization");
      expect(auth).toBe(`Basic ${btoa(`${ENV.CLIENT_ID}:${ENV.CLIENT_SECRET}`)}`);
    }
  });

  test("still refuses when the revoke fails or GitHub refuses it", async () => {
    for (const revoke of ["throw", 401] as const) {
      const gh = github({ user: 9999, revoke });
      const { response } = await signIn(gh);
      expect(response.status).toBe(403);
      await expectNoToken(response);
    }
    expect(logText()).toContain("revoking a refused token");
    expectCleanLog();
  });

  test("revokes the token when GitHub can't say who signed in, and says it didn't work", async () => {
    for (const gh of [github({ user: { status: 502 } }), github({ userThrows: true })]) {
      const { response } = await signIn(gh);
      expect(response.status).toBe(500);
      await expectNoToken(response);
      expect(gh.revoked().length).toBe(1);
    }
    expect(logText()).toContain("GitHub's /user answered 502");
    expectCleanLog();
  });

  test("refuses and revokes when GitHub's answer about who signed in isn't JSON", async () => {
    const gh = github();
    const notJson: Fetcher = async (url, init) =>
      url === "https://api.github.com/user" ? new Response("oops", { status: 200 }) : gh.fetcher(url, init);
    const { response } = await signIn({ ...gh, fetcher: notJson });
    expect(response.status).toBe(403);
    await expectNoToken(response);
    expect(gh.revoked().length).toBe(1);
  });

  test("refuses a sign-in it didn't start: no cookie, a wrong state, a cookie it didn't sign, or no code", async () => {
    const { cookie, state } = await startSignIn();
    const forged = cookie.replace(/\.[\w-]+$/, ".forgedsignature0000000000000000000000000000");
    // Another nonce in the cookie, with its signature left as it was.
    const swapped = cookie.replace(NONCE, "Z".repeat(43));
    for (const request of [
      get(`/callback?code=abc&state=${state}`),
      get(`/callback?code=abc&state=${state}x`, cookie),
      get(`/callback?code=abc&state=${state}`, forged),
      get(`/callback?code=abc&state=${state}`, swapped),
      get(`/callback?state=${state}`, cookie),
      get("/callback?code=abc", cookie),
    ]) {
      const gh = github();
      const response = await handle(request, ENV, gh.fetcher);
      expect(response.status).toBe(400);
      await expectNoToken(response);
      expect(gh.calls).toEqual([]);
    }
  });

  test("refuses a sign-in that took longer than ten minutes", async () => {
    const { cookie, state } = await startSignIn();
    setSystemTime(new Date(Date.now() + 601 * 1000));
    const gh = github();
    const response = await handle(get(`/callback?code=abc&state=${state}`, cookie), ENV, gh.fetcher);
    expect(response.status).toBe(400);
    await expectNoToken(response);
    expect(gh.calls).toEqual([]);
  });

  test("fails closed, with no token, when the exchange fails, answers oddly or the connection drops", async () => {
    const dropped: Fetcher = async () => {
      throw new Error("connection dropped");
    };
    for (const fetcher of [
      async () => new Response("down", { status: 502 }),
      github({ exchange: { error: "bad_verification_code" } }).fetcher,
      async () => new Response("oops", { status: 200 }),
      dropped,
    ]) {
      const { response } = await signIn({ calls: [], fetcher, revoked: () => [] });
      expect(response.status).toBe(500);
      await expectNoToken(response);
    }
    expect(logText()).toContain("GitHub returned no token: bad_verification_code");
    expect(logText()).toContain("sign-in failed unexpectedly");
    expectCleanLog();
  });
});

describe("the rest", () => {
  test("/version reports the Worker's version, readable from the dashboard", async () => {
    const response = await handle(get("/version"), ENV, github().fetcher);
    expect(await response.json()).toEqual({ version: WORKER_VERSION });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("anything else is refused, and so is any method but GET", async () => {
    expect((await handle(get("/"), ENV, github().fetcher)).status).toBe(404);
    const post = new Request(`${WORKER}/login`, { method: "POST" });
    expect((await handle(post, ENV, github().fetcher)).status).toBe(405);
  });

  test("a Worker set up wrong refuses every request rather than guessing, and says which setting", async () => {
    for (const [change, setting] of [
      [{ OWNER_ID: "octo-cat" }, /OWNER_ID/],
      [{ OWNER_ID: "0" }, /OWNER_ID/],
      [{ OWNER_ID: " 4242 " }, /OWNER_ID/],
      [{ OWNER_ID: "1e3" }, /OWNER_ID/],
      [{ OWNER_ID: "9".repeat(16) }, /OWNER_ID/],
      [{ CLIENT_ID: "no" }, /CLIENT_ID/],
      [{ CLIENT_SECRET: "" }, /CLIENT_SECRET/],
      [{ STATE_KEY: "short" }, /STATE_KEY/],
      [{ STATE_KEY: "zz".repeat(32) }, /STATE_KEY/],
      [{ DASHBOARD_URL: "http://octo-cat.github.io/stats/dashboard/" }, /DASHBOARD_URL/],
      [{ DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/#x" }, /DASHBOARD_URL/],
      [{ DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/?x" }, /DASHBOARD_URL/],
      [{ DASHBOARD_URL: "not an address" }, /DASHBOARD_URL/],
    ] as const) {
      const env = { ...ENV, ...change };
      expect(() => configFrom(env)).toThrow(setting);
      expect((await handle(get(`/login?nonce=${NONCE}`), env, github().fetcher)).status).toBe(500);
    }
  });
});
