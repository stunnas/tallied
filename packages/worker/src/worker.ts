// The dashboard's sign-in Worker. Each user deploys their own to Cloudflare (`workers.dev`), with their own sign-in
// GitHub App, installed only on their Tallied repo. A browser can't swap GitHub's sign-in code for a token itself,
// since GitHub's token endpoint doesn't answer browsers, so this does, and gives the token only to the repo's owner.
//
// The flow: the dashboard's Sign in goes to /login, which sends the browser to GitHub with a one-time `state` and a
// PKCE challenge, both kept in a short-lived cookie signed with STATE_KEY; GitHub sends it back to /callback, which
// checks them, swaps the code for a token with the App's client secret, asks GitHub who signed in, and sends the token
// to the dashboard address fixed in its config, in the URL fragment, which never reaches a server. Anyone but the
// owner, by numeric ID, gets a refusal and their token is revoked. GitHub's refresh token is dropped: the page signs in
// again when its token expires. Every error ends in a refusal without a token: it fails closed.
//
// Nothing about anyone is stored: the Worker holds only its config (vars) and the client secret and state key
// (secrets), which `wrangler` sets.

/** The Worker's version, which /version reports so the dashboard can say when it's out of date. */
export const WORKER_VERSION = "1";

export interface Env {
  /** The sign-in App's client ID. */
  readonly CLIENT_ID: string;
  /** The sign-in App's client secret: a Worker secret, never a var. */
  readonly CLIENT_SECRET: string;
  /** The Tallied repo owner's numeric GitHub user ID: the only account that gets a token. */
  readonly OWNER_ID: string;
  /** The dashboard's exact address (`https://<owner>.github.io/<repo>/dashboard/`), where tokens go and nowhere else. */
  readonly DASHBOARD_URL: string;
  /** A random key, at least 32 bytes in hex, that signs the sign-in cookie: a Worker secret. */
  readonly STATE_KEY: string;
}

/** How the Worker reaches GitHub; tests pass their own. */
export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const COOKIE = "tallied_sign_in";
/** How long a sign-in may take between /login and /callback. */
const SIGN_IN_SECONDS = 600;

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env, fetch),
};

/** Answers one request. Any error, from a bad config to GitHub failing, is a refusal with no token. */
export async function handle(request: Request, env: Env, fetcher: Fetcher): Promise<Response> {
  try {
    const config = checked(env);
    const url = new URL(request.url);
    if (request.method !== "GET") return refuse(405, "Only GET is answered here.");
    if (url.pathname === "/version") return json({ version: WORKER_VERSION });
    if (url.pathname === "/login") return await login(url, config);
    if (url.pathname === "/callback") return await callback(request, url, config, fetcher);
    return refuse(404, "Nothing here.");
  } catch (error) {
    // The message is the Worker's own (a config or GitHub failure), never a token; it goes to the Worker's log only.
    console.error(error instanceof Error ? error.message : "sign-in failed");
    return refuse(500, "Signing in didn't work. Try again from the dashboard.");
  }
}

interface Config {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly ownerId: number;
  readonly dashboard: URL;
  readonly key: Uint8Array<ArrayBuffer>;
}

/** The config, checked: a Worker set up wrong refuses every sign-in rather than guessing. */
export function checked(env: Env): Config {
  const ownerId = Number(env.OWNER_ID);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) throw new Error("OWNER_ID isn't a GitHub user ID");
  if (!/^[A-Za-z0-9.]{8,64}$/.test(env.CLIENT_ID ?? "")) throw new Error("CLIENT_ID isn't a client ID");
  if ((env.CLIENT_SECRET ?? "").length < 20) throw new Error("CLIENT_SECRET isn't set");
  if (!/^([0-9a-f]{2}){32,}$/i.test(env.STATE_KEY ?? "")) throw new Error("STATE_KEY isn't 32 bytes or more of hex");
  const dashboard = new URL(env.DASHBOARD_URL);
  if (dashboard.protocol !== "https:" || dashboard.hash !== "" || dashboard.search !== "") {
    throw new Error("DASHBOARD_URL isn't a plain https address");
  }
  const key = Uint8Array.from((env.STATE_KEY.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
  return { clientId: env.CLIENT_ID, clientSecret: env.CLIENT_SECRET, ownerId, dashboard, key };
}

/** /login: off to GitHub, with a one-time state and a PKCE challenge kept in a signed cookie. */
async function login(url: URL, config: Config): Promise<Response> {
  const state = randomText(32);
  const verifier = randomText(48);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encode(verifier))));
  const expires = Math.floor(Date.now() / 1000) + SIGN_IN_SECONDS;
  const value = `${state}.${verifier}.${expires}`;
  const cookie = `${value}.${await sign(config.key, value)}`;
  const github = new URL("https://github.com/login/oauth/authorize");
  github.searchParams.set("client_id", config.clientId);
  github.searchParams.set("redirect_uri", new URL("/callback", url).href);
  github.searchParams.set("state", state);
  github.searchParams.set("code_challenge", challenge);
  github.searchParams.set("code_challenge_method", "S256");
  return redirect(github.href, [
    `${COOKIE}=${cookie}; Max-Age=${SIGN_IN_SECONDS}; Path=/callback; HttpOnly; Secure; SameSite=Lax`,
  ]);
}

/** /callback: check the state, swap the code, check who signed in, and send the owner's token to the dashboard. */
async function callback(request: Request, url: URL, config: Config, fetcher: Fetcher): Promise<Response> {
  const cleared = `${COOKIE}=; Max-Age=0; Path=/callback; HttpOnly; Secure; SameSite=Lax`;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const saved = await savedSignIn(request, config.key);
  if (code === null || state === null || saved === undefined || !sameText(state, saved.state)) {
    return refuse(400, "That sign-in didn't start here, or took too long. Try again from the dashboard.", [cleared]);
  }
  const exchange = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: new URL("/callback", url).href,
      code_verifier: saved.verifier,
    }),
  });
  if (!exchange.ok) throw new Error(`GitHub's token exchange answered ${exchange.status}`);
  // The refresh token GitHub also returns is never read: it would outlive the 8 hours the page may keep a token.
  const answer = (await exchange.json()) as { access_token?: unknown; expires_in?: unknown };
  const token = answer.access_token;
  if (typeof token !== "string" || !/^[\w-]{20,255}$/.test(token)) throw new Error("GitHub returned no token");
  const lifetime = typeof answer.expires_in === "number" && answer.expires_in > 0 ? answer.expires_in : 8 * 3600;
  const who = await fetcher("https://api.github.com/user", {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "user-agent": "tallied" },
  });
  const user = who.ok ? ((await who.json()) as { id?: unknown }) : {};
  if (user.id !== config.ownerId) {
    await revoke(token, config, fetcher);
    return refuse(403, "Only this Tallied repo's owner can sign in to its dashboard.", [cleared]);
  }
  const expires = Date.now() + Math.min(lifetime, 8 * 3600) * 1000;
  const to = new URL(config.dashboard);
  to.hash = new URLSearchParams({ "tallied-token": token, expires: String(expires) }).toString();
  return redirect(to.href, [cleared]);
}

/** Revokes a token issued to someone who may not have it. A failure here still ends in the refusal. */
async function revoke(token: string, config: Config, fetcher: Fetcher): Promise<void> {
  try {
    await fetcher(`https://api.github.com/applications/${config.clientId}/token`, {
      method: "DELETE",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`,
        "content-type": "application/json",
        "user-agent": "tallied",
      },
      body: JSON.stringify({ access_token: token }),
    });
  } catch {
    console.error("revoking a refused token failed");
  }
}

/** The state and verifier from the sign-in cookie, if it's there, signed by this Worker and not expired. */
async function savedSignIn(
  request: Request,
  key: Uint8Array<ArrayBuffer>,
): Promise<{ readonly state: string; readonly verifier: string } | undefined> {
  const raw = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const parts = raw?.split(".") ?? [];
  if (parts.length !== 4) return undefined;
  const [state = "", verifier = "", expires = "", mac = ""] = parts;
  if (!sameText(mac, await sign(key, `${state}.${verifier}.${expires}`))) return undefined;
  if (!(Number(expires) > Math.floor(Date.now() / 1000))) return undefined;
  return { state, verifier };
}

async function sign(key: Uint8Array<ArrayBuffer>, value: string): Promise<string> {
  const hmac = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", hmac, encode(value))));
}

/** Compares two strings in time that doesn't depend on where they differ. */
function sameText(a: string, b: string): boolean {
  const x = encode(a);
  const y = encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const encode = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** Random text for a state or a PKCE verifier: `bytes` random bytes, base64url. */
function randomText(bytes: number): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Every answer: never cached, never sent as a referrer, never framed. */
const SAFE = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
};

function redirect(location: string, cookies: readonly string[]): Response {
  const headers = new Headers({ ...SAFE, location });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
}

function refuse(status: number, message: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ ...SAFE, "content-type": "text/plain; charset=utf-8" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(`${message}\n`, { status, headers });
}

function json(value: unknown): Response {
  return new Response(`${JSON.stringify(value)}\n`, {
    headers: { ...SAFE, "content-type": "application/json", "access-control-allow-origin": "*" },
  });
}
