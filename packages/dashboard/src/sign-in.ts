// Signing in to the dashboard, the page's side. The owner's own sign-in Worker (packages/worker) swaps GitHub's sign-in
// code for a token and sends the browser back here with the token in the address's fragment, which never reaches a
// server. This takes it out of the address at once (so it's not in the address bar, a bookmark or the history), keeps
// it in this tab's session storage until it expires (at most GitHub's 8 hours), and drops it on Sign out.
//
// Where the Worker is comes from dashboard/sign-in.json, which a run publishes beside the dashboard, naming the Worker
// when the TALLIED_SIGN_IN_URL variable is set; it's read as untrusted, checked again to be a plain https address, and
// only ever used to build the Worker's /login address, never put into the page. With none, there's no Sign in.
//
// A page that's framed, or was opened by another page, never takes a token: another page on this origin (every Pages
// site of the account shares it) could reach into it. The token, once taken, is sent only to api.github.com.

/** How long a token is trusted at most, whatever the address says: GitHub's user-token lifetime. */
export const SESSION_MAX_MS = 8 * 3600 * 1000;

/** Where this tab keeps its sign-in. */
export const SESSION_KEY = "tallied.session";

/** A sign-in: GitHub's token for the Tallied repo, and when it stops working. */
export interface Session {
  readonly token: string;
  /** Milliseconds since the epoch. */
  readonly expires: number;
}

/** The form GitHub's user tokens take; anything else is refused. */
const TOKEN = /^[\w-]{20,255}$/;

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
  const plain = url.protocol === "https:" && url.port === "" && url.pathname === "/" && url.origin.length <= 200;
  return plain ? url : undefined;
}

/** Where Sign in sends the browser: the Worker's /login. */
export const loginAddress = (worker: URL): string => new URL("/login", worker.origin).href;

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
 * removed, and the page opens Settings; the token is kept only when it's well formed, unexpired and the page isn't
 * framed or opened by another page. Returns the kept session, or undefined.
 */
export function takeSignIn(browser: Browser): Session | undefined {
  const url = new URL(browser.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const token = fragment.get("tallied-token");
  if (token === null) return undefined;
  url.hash = "settings";
  browser.history.replaceState(null, "", url.href);
  if (browser.embedded) return undefined;
  const session = checked({ token, expires: Number(fragment.get("expires")) }, browser.now());
  if (session === undefined) return undefined;
  try {
    browser.storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage blocked: the sign-in lasts only while this page stays open, in app.tsx's state.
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

/** The real browser, for the page. */
export function thisBrowser(): Browser {
  let embedded: boolean;
  try {
    embedded = window.top !== window.self || window.opener !== null;
  } catch {
    // Reading window.top across origins throws: framed by another site.
    embedded = true;
  }
  return { location: window.location, history: window.history, storage: sessionStorage, embedded, now: Date.now };
}
