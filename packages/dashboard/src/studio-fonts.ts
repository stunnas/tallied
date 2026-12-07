// The fonts the Card studio draws cards with, fetched from the page's own site: each run publishes every font file
// render-cards ships at dashboard/fonts/<sha256>.txt, in base64 (scripts/build.ts). The renderer asks for a file by its
// path and the SHA-256 render-cards' fonts.json records for it; this fetches it by that name, and the renderer checks
// the bytes against the same SHA-256 before using them (render-cards' readFontFile), so a stale or cut-off file beside
// this script is refused rather than drawn with.
import { fromBase64 } from "@tallied/render-cards";
import { onceBySha256 } from "./studio-cache.ts";

/** Far more than the largest font's base64 (about 1.4 MB), so a larger response is refused before it's decoded. */
export const MAX_FONT_TEXT_LENGTH = 4 * 1024 * 1024;

/**
 * A font file's bytes by its recorded SHA-256, fetched once from `dashboard` (the page's folder) and tried again after
 * a failure (studio-cache.ts).
 */
export function fontFiles(
  dashboard: URL,
  fetcher: typeof fetch = fetch,
): (path: string, sha256: string) => Promise<Uint8Array> {
  const bytesOf = onceBySha256((sha256) => fetchFont(new URL(`fonts/${sha256}.txt`, dashboard), fetcher));
  return (_path, sha256) => bytesOf(sha256);
}

async function fetchFont(url: URL, fetcher: typeof fetch): Promise<Uint8Array> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`a font file couldn't be fetched (HTTP ${response.status})`);
  const text = (await response.text()).trim();
  if (text.length > MAX_FONT_TEXT_LENGTH) throw new Error("a font file is larger than any font Tallied ships");
  try {
    return fromBase64(text);
  } catch {
    throw new Error("a font file isn't base64, as the build writes it");
  }
}
