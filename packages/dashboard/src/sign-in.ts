// Signing in to the dashboard, the page's side. The owner's own sign-in Worker (packages/worker) swaps GitHub's sign-in
// code for a token and sends the browser back here with the token in the address's fragment, which never reaches a
// server. This takes it out of the address at once (so it's not in the address bar, a bookmark made later, or this
// tab's back and forward; the browser's own history may still keep the address it loaded), keeps
// it in this tab's session storage until it expires (at most GitHub's 8 hours), and drops it on Sign out.
//
// Sign in makes a one-time code (a nonce), keeps it in this tab, and sends it to the Worker's /login; the Worker signs
// it into its sign-in cookie and hands it back with the token. A token is taken only with the nonce this tab kept, and
// the nonce is dropped either way, so a link carrying someone else's token, or a sign-in this tab didn't start, signs
// nobody in. Where the browser blocks storage there's nowhere to keep the nonce, so Sign in says it can't.
//
// Where the Worker is comes from dashboard/sign-in.json, which a run publishes beside the dashboard, naming the Worker
// when the TALLIED_SIGN_IN_URL variable is set; it's read as untrusted, checked again to be a plain https address, and
// used only as the origin of the /login address Sign in sends the browser to. With none, there's no Sign in.
//
// A page that's framed, or was opened by another page, never takes a token, so a page elsewhere can't start a sign-in
// and use the dashboard that takes it. The token, once taken, is sent only to api.github.com. What this can't stop:
// every Pages site of the account shares the <owner>.github.io origin, so a script on any of them could read the
// token from this tab's session storage, or from a sign-in it opened itself. Sign-in is only as safe as every Pages
// site on the account; the token reaches only the one repo the sign-in App is installed on, where it can write the
// contents and pull requests (Save needs that) and, if the App has Actions write, its runs (Approve and run needs that);
// the README's "The sign-in Worker" lists what that lets a stolen token do.

/** How long a token is trusted at most, whatever the address says: GitHub's user-token lifetime, as the Worker's. */
export const SESSION_MAX_MS = 8 * 3600 * 1000;

/** The longest Worker address taken, as the Action publishes it (its MAX_SIGN_IN_ADDRESS). */
export const MAX_ADDRESS = 200;

/** Where this tab keeps its sign-in. */
export const SESSION_KEY = "tallied.session";

/** Where this tab keeps the nonce of the sign-in it started, until the Worker sends the browser back. */
export const NONCE_KEY = "tallied.sign-in";

/** A sign-in: GitHub's token for the Tallied repo, and when it stops working. */
export interface Session {
  readonly token: string;
  /** Milliseconds since the epoch. */
  readonly expires: number;
}

/** The form a GitHub App's user tokens take (ghu_ and their letters); anything else, a classic token included, is refused. */
const TOKEN = /^ghu_[A-Za-z0-9_]{16,251}$/;

/**
 * The sign-in Worker's address from sign-in.json's text: a plain https origin, or undefined for anything else (no
 * file, text that isn't JSON, or an address with a path, port, credentials, query or fragment).
 */
export function signInAddress(text: string | undefined): URL | undefined {
  if (text === undefined) return undefined;
  let value: unknown;
  try {
    value = (JSON.parse(text) as { url?: unknown }).url;
  } catch {
    return undefined;
  }
  if (typeof value !== "string" || /[?#@]/.test(value)) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const plain =
    url.protocol === "https:" && url.port === "" && url.pathname === "/" && url.origin.length <= MAX_ADDRESS;
  return plain ? url : undefined;
}

/** Reads where the Worker is from the sign-in file at `url`: undefined when there's none, or it can't be read. */
export async function loadSignIn(url: URL, fetcher: typeof fetch = fetch): Promise<URL | undefined> {
  try {
    const response = await fetcher(url, { cache: "no-cache" });
    return response.ok ? signInAddress(await response.text()) : undefined;
  } catch {
    return undefined;
  }
}

/** Where Sign in sends the browser: the Worker's /login, with the nonce this tab kept. */
export const loginAddress = (worker: URL, nonce: string): string => {
  const url = new URL("/login", worker.origin);
  url.searchParams.set("nonce", nonce);
  return url.href;
};

/**
 * Starts a sign-in: makes a nonce, keeps it in this tab, and returns the Worker's /login address to send the browser
 * to; undefined where the browser won't keep it (blocked storage), as the sign-in couldn't be taken back.
 */
export function startSignIn(storage: Browser["storage"], worker: URL, random = randomNonce): string | undefined {
  const nonce = random();
  try {
    storage.setItem(NONCE_KEY, nonce);
    if (storage.getItem(NONCE_KEY) !== nonce) return undefined;
  } catch {
    return undefined;
  }
  return loginAddress(worker, nonce);
}

/** 32 random bytes, base64url: the form the Worker takes (worker.ts's NONCE and base64url, kept in step). */
function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** The parts of the browser this uses, so tests can give their own. */
export interface Browser {
  readonly location: { readonly href: string };
  readonly history: { replaceState(data: unknown, unused: string, url: string): void };
  readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** Whether this page is framed, or was opened by another page. */
  readonly embedded: boolean;
  readonly now: () => number;
}

/**
 * Takes a sign-in from the address the Worker sent the browser back to, if there is one: the fragment is always
 * removed, the kept nonce is always dropped, and the page opens Settings; the token is kept only when the nonce is the
 * one this tab kept, the token is well formed and unexpired, and the page isn't framed or opened by another page.
 * Returns the kept session, or undefined.
 */
export function takeSignIn(browser: Browser): Session | undefined {
  const url = new URL(browser.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const token = fragment.get("tallied-token");
  if (token === null) return undefined;
  url.hash = "settings";
  browser.history.replaceState(null, "", url.href);
  let kept: string | null = null;
  try {
    kept = browser.storage.getItem(NONCE_KEY);
    browser.storage.removeItem(NONCE_KEY);
  } catch {
    // Blocked storage: no nonce was kept, so this sign-in wasn't started here.
  }
  if (browser.embedded) return undefined;
  if (kept === null || kept === "" || fragment.get("nonce") !== kept) return undefined;
  const session = checked({ token, expires: Number(fragment.get("expires")) }, browser.now());
  if (session === undefined) return undefined;
  try {
    browser.storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage that kept the nonce but won't take the session (full): the sign-in lasts only while this page stays
    // open, in app.tsx's state.
  }
  return session;
}

/** The sign-in this tab keeps, if it's still good; an expired or malformed one is dropped. */
export function keptSession(browser: Pick<Browser, "storage" | "now" | "embedded">): Session | undefined {
  if (browser.embedded) return undefined;
  let stored: unknown;
  try {
    stored = JSON.parse(browser.storage.getItem(SESSION_KEY) ?? "null");
  } catch {
    stored = null;
  }
  const session =
    typeof stored === "object" && stored !== null ? checked(stored as Partial<Session>, browser.now()) : undefined;
  if (session === undefined) forget(browser.storage);
  return session;
}

/** Signs out: the tab forgets the token. (It still works at GitHub until it expires, at most 8 hours.) */
export function forget(storage: Browser["storage"]): void {
  try {
    storage.removeItem(SESSION_KEY);
  } catch {
    // Nothing kept to remove.
  }
}

/** A session only when its token looks like GitHub's and it expires in the future, within 8 hours. */
function checked(session: Partial<Session>, now: number): Session | undefined {
  const { token, expires } = session;
  if (typeof token !== "string" || !TOKEN.test(token)) return undefined;
  if (typeof expires !== "number" || !Number.isFinite(expires) || expires <= now) return undefined;
  return { token, expires: Math.min(expires, now + SESSION_MAX_MS) };
}

/** Storage that keeps nothing, for a browser that blocks session storage: the page still starts, just signed out. */
const NO_STORAGE: Browser["storage"] = {
  getItem: () => null,
  setItem: () => {
    throw new Error("storage is blocked");
  },
  removeItem: () => undefined,
};

/** The real browser, for the page. */
export function thisBrowser(): Browser {
  let embedded: boolean;
  try {
    embedded = window.top !== window.self || window.opener !== null;
  } catch {
    // Reading window.top across origins throws: framed by another site.
    embedded = true;
  }
  let storage: Browser["storage"];
  try {
    // Reading sessionStorage itself throws where the browser blocks storage for the site.
    storage = window.sessionStorage;
  } catch {
    storage = NO_STORAGE;
  }
  return { location: window.location, history: window.history, storage, embedded, now: Date.now };
}
