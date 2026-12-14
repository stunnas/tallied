// A Pages site's address, from the Pages API's answer: the Action reads its baseline from it, and the setup command
// checks it before a first run. Both need the same rule, so it lives here. It imports nothing, so a bundle that takes
// only this module carries nothing else of core.

/** The message when a Pages site has no HTTPS address, saying where to fix it. */
export const NO_HTTPS_SITE = "the Pages site has no HTTPS address: turn on Enforce HTTPS in Settings → Pages";

/** The same message starting a sentence. */
export const NO_HTTPS_SITE_SENTENCE = "The Pages site has no HTTPS address: turn on Enforce HTTPS in Settings → Pages";

/** The site's address with a trailing slash, from a Pages API answer's body; undefined unless it's an https address. */
export function pagesSite(body: unknown): URL | undefined {
  const htmlUrl = typeof body === "object" && body !== null ? (body as { html_url?: unknown }).html_url : undefined;
  if (typeof htmlUrl !== "string" || !htmlUrl.startsWith("https://")) return undefined;
  try {
    return new URL(htmlUrl.endsWith("/") ? htmlUrl : `${htmlUrl}/`);
  } catch {
    return undefined;
  }
}
