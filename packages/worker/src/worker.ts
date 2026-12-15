// The dashboard's sign-in Worker. Each user deploys their own to Cloudflare (`workers.dev`), with their own sign-in
// GitHub App installed only on their Tallied repo; Tallied's setup command (packages/create-tallied) deploys this file
// as it is. A browser can't swap GitHub's sign-in code for a token itself, since GitHub's token endpoint doesn't
// answer browsers, so this does, and gives the token only to the repo's owner. This header is where the flow is
// described.
//
// - /login takes the dashboard's `nonce`, a one-time code the dashboard keeps in its tab, and sends the browser to
//   GitHub with a one-time `state` and a PKCE challenge. The state, the PKCE verifier and the nonce stay in a cookie the
//   Worker signs with STATE_KEY, for ten minutes. A /login without a nonce in the form the dashboard makes is refused;
//   the Worker checks only its form, and what ties a token to the tab is the dashboard's match of it, below.
// - /callback checks the cookie's signature and expiry and that GitHub sent back the same state, then swaps the code
//   for a token with the App's client secret and the verifier, and asks GitHub who signed in. The repo's owner,
//   matched by numeric user ID against OWNER_ID, is sent to DASHBOARD_URL with the token, its expiry and the nonce in
//   the URL fragment, which never reaches a server; the dashboard takes the token only with the nonce it kept
//   (packages/dashboard/src/sign-in.ts). Anyone else is refused, and the Worker asks GitHub to revoke their token.
// - A token GitHub issues without an expiry (the App's "Expire user authorization tokens" turned off) is refused and
//   revoked, so the dashboard only ever gets one of GitHub's expiring tokens, which last 8 hours, and the expiry it's
//   told is GitHub's, capped at 8 hours. GitHub's refresh token is never read or passed on.
// - Any error, a config set up wrong included, ends in a refusal without a token; once a token exists, every path but
//   the owner's success asks GitHub to revoke it. The log gets only messages the Worker writes, with at most an HTTP
//   status or GitHub's short error code in them, never a token or a raw error.
// - /version reports the Worker's version, so the dashboard will be able to say when it's out of date.
//
// Nothing about anyone is stored: the Worker holds only its config (vars) and the client secret and state key
// (Worker secrets).

/** The Worker's version, which /version reports. */
export const WORKER_VERSION = "2";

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
/** The form of the dashboard's nonce: base64url, as it makes it (32 random bytes), with room either side. */
const NONCE = /^[\w-]{22,64}$/;
/** How long a sign-in may take between /login and /callback. */
const SIGN_IN_SECONDS = 600;
/** The longest a token handed to the dashboard may last: GitHub's user-token lifetime. */
export const TOKEN_MAX_SECONDS = 8 * 3600;
/** Where the sign-in cookie is sent and how it's guarded, the same when it's set and when it's cleared. */
const COOKIE_RULES = "Path=/callback; HttpOnly; Secure; SameSite=Lax";
/** The cookie that clears the sign-in once it's used or refused. */
const CLEARED = `${COOKIE}=; Max-Age=0; ${COOKIE_RULES}`;
const GITHUB_API = { accept: "application/vnd.github+json", "user-agent": "tallied" };

/** A failure with a message the Worker wrote, which is all that's ever logged. */
class SignInError extends Error {}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env, fetch),
};

/** Answers one request. Any error, from a bad config to GitHub failing, is a refusal with no token. */
export async function handle(request: Request, env: Env, fetcher: Fetcher): Promise<Response> {
  try {
    const config = configFrom(env);
    const url = new URL(request.url);
    if (request.method !== "GET") return refuse(405, "Only GET is answered here.");
    if (url.pathname === "/version") return json({ version: WORKER_VERSION });
    if (url.pathname === "/login") return await login(url, config);
    if (url.pathname === "/callback") return await callback(request, url, config, fetcher);
    return refuse(404, "Nothing here.");
  } catch (error) {
    console.error(error instanceof SignInError ? error.message : "sign-in failed unexpectedly");
    return refuse(500, "Signing in didn't work. Try again from the dashboard.", [CLEARED]);
  }
}

interface Config {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly ownerId: number;
  readonly dashboard: URL;
  readonly key: Uint8Array<ArrayBuffer>;
}

/** The Worker's config, checked: one set up wrong refuses every request rather than guessing. */
export function configFrom(env: Env): Config {
  if (!/^[1-9]\d{0,14}$/.test(env.OWNER_ID ?? "")) throw new SignInError("OWNER_ID isn't a GitHub user ID");
  if (!/^[A-Za-z0-9.]{8,64}$/.test(env.CLIENT_ID ?? "")) throw new SignInError("CLIENT_ID isn't a client ID");
  if ((env.CLIENT_SECRET ?? "").length < 20) throw new SignInError("CLIENT_SECRET isn't set");
  if (!/^([0-9a-f]{2}){32,}$/i.test(env.STATE_KEY ?? "")) {
    throw new SignInError("STATE_KEY isn't 32 bytes or more of hex");
  }
  let dashboard: URL;
  try {
    dashboard = new URL(env.DASHBOARD_URL);
  } catch {
    throw new SignInError("DASHBOARD_URL isn't an address");
  }
  if (dashboard.protocol !== "https:" || dashboard.hash !== "" || dashboard.search !== "") {
    throw new SignInError("DASHBOARD_URL isn't a plain https address");
  }
  const key = Uint8Array.from((env.STATE_KEY.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
  return { clientId: env.CLIENT_ID, clientSecret: env.CLIENT_SECRET, ownerId: Number(env.OWNER_ID), dashboard, key };
}

/**
 * /login: checks the dashboard's nonce, then off to GitHub with a one-time state and a PKCE challenge, the state,
 * verifier and nonce in a signed cookie.
 */
async function login(url: URL, config: Config): Promise<Response> {
  const nonce = url.searchParams.get("nonce") ?? "";
  if (!NONCE.test(nonce)) return refuse(400, "Start signing in from the dashboard's Sign in button.");
  const state = randomText(32);
  const verifier = randomText(48);
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encode(verifier))));
  const expires = Math.floor(Date.now() / 1000) + SIGN_IN_SECONDS;
  const value = `${state}.${verifier}.${nonce}.${expires}`;
  const cookie = `${value}.${await sign(config.key, value)}`;
  const github = new URL("https://github.com/login/oauth/authorize");
  github.searchParams.set("client_id", config.clientId);
  github.searchParams.set("redirect_uri", new URL("/callback", url).href);
  github.searchParams.set("state", state);
  github.searchParams.set("code_challenge", challenge);
  github.searchParams.set("code_challenge_method", "S256");
  return redirect(github.href, [`${COOKIE}=${cookie}; Max-Age=${SIGN_IN_SECONDS}; ${COOKIE_RULES}`]);
}

/** /callback: check the state, swap the code, check who signed in, and send the owner's token to the dashboard. */
async function callback(request: Request, url: URL, config: Config, fetcher: Fetcher): Promise<Response> {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const saved = await savedSignIn(request, config.key);
  if (code === null || state === null || saved === undefined || !sameText(state, saved.state)) {
    return refuse(400, "That sign-in didn't start here, or took too long. Try again from the dashboard.", [CLEARED]);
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
  if (!exchange.ok) throw new SignInError(`GitHub's token exchange answered ${exchange.status}`);
  // The refresh token GitHub also returns is never read: it would outlive the 8 hours the page may keep a token.
  const answer = (await exchange.json().catch(() => ({}))) as {
    access_token?: unknown;
    expires_in?: unknown;
    error?: unknown;
  };
  const token = answer.access_token;
  if (typeof token !== "string" || token === "") {
    const reason = typeof answer.error === "string" && /^[a-z_]{1,40}$/.test(answer.error) ? `: ${answer.error}` : "";
    throw new SignInError(`GitHub returned no token${reason}`);
  }
  // From here a token exists, so every way out but the owner's success asks GitHub to revoke it.
  let handedOver = false;
  try {
    if (!/^[\w-]{20,255}$/.test(token)) throw new SignInError("GitHub returned a token in a form it doesn't use");
    const lifetime = answer.expires_in;
    if (typeof lifetime !== "number" || !(lifetime > 0)) {
      throw new SignInError("GitHub issued a token without an expiry: turn on the App's user-token expiry");
    }
    const who = await fetcher("https://api.github.com/user", {
      headers: { ...GITHUB_API, authorization: `Bearer ${token}` },
    });
    if (!who.ok) throw new SignInError(`GitHub's /user answered ${who.status}`);
    const user = (await who.json().catch(() => ({}))) as { id?: unknown };
    if (user.id !== config.ownerId) {
      return refuse(403, "Only this Tallied repo's owner can sign in to its dashboard.", [CLEARED]);
    }
    const expires = Date.now() + Math.min(lifetime, TOKEN_MAX_SECONDS) * 1000;
    const to = new URL(config.dashboard);
    to.hash = new URLSearchParams({ "tallied-token": token, expires: String(expires), nonce: saved.nonce }).toString();
    handedOver = true;
    return redirect(to.href, [CLEARED]);
  } finally {
    if (!handedOver) await revoke(token, config, fetcher);
  }
}

/** Asks GitHub to revoke a token that mustn't be used. A failure is logged and still ends in the refusal. */
async function revoke(token: string, config: Config, fetcher: Fetcher): Promise<void> {
  try {
    const response = await fetcher(`https://api.github.com/applications/${config.clientId}/token`, {
      method: "DELETE",
      headers: {
        ...GITHUB_API,
        authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ access_token: token }),
    });
    if (!response.ok) console.error(`revoking a refused token answered ${response.status}`);
  } catch {
    console.error("revoking a refused token failed");
  }
}

/** The state, verifier and nonce from the sign-in cookie, if it's there, signed by this Worker and not expired. */
async function savedSignIn(
  request: Request,
  key: Uint8Array<ArrayBuffer>,
): Promise<{ readonly state: string; readonly verifier: string; readonly nonce: string } | undefined> {
  const raw = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  const parts = raw?.split(".") ?? [];
  if (parts.length !== 5) return undefined;
  const [state = "", verifier = "", nonce = "", expires = "", mac = ""] = parts;
  if (!sameText(mac, await sign(key, `${state}.${verifier}.${nonce}.${expires}`))) return undefined;
  if (!(Number(expires) > Math.floor(Date.now() / 1000))) return undefined;
  return { state, verifier, nonce };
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

/** Bytes in base64url, without padding: the form of the dashboard's nonce too (sign-in.ts's randomNonce, kept in step). */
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
