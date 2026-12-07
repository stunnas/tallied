// The fonts the Card studio draws cards with, fetched from the page's own site: each run publishes every font file
// render-cards ships at dashboard/fonts/<sha256>.txt, in base64 (scripts/build.ts). The renderer asks for a file by its
// path and the SHA-256 render-cards' fonts.json records for it; this fetches it by that name, and the renderer checks
// the bytes against the same SHA-256 before using them (render-cards' readFontFile), so a stale or cut-off file beside
// this script is refused rather than drawn with.
import { fromBase64 } from "@tallied/render-cards";

/** Far more than the largest font's base64 (about 1.4 MB), so a larger response is refused before it's decoded. */
export const MAX_FONT_TEXT_LENGTH = 4 * 1024 * 1024;

const SHA256 = /^[0-9a-f]{64}$/;

/** A font file's bytes by its recorded SHA-256, fetched once from `dashboard` (the page's folder). */
export function fontFiles(dashboard: URL): (path: string, sha256: string) => Promise<Uint8Array> {
  const fetched = new Map<string, Promise<Uint8Array>>();
  return (path, sha256) => {
    if (!SHA256.test(sha256)) return Promise.reject(new Error(`${path} has no SHA-256 to fetch it by`));
    let bytes = fetched.get(sha256);
    if (bytes === undefined) {
      bytes = fetchFont(new URL(`fonts/${sha256}.txt`, dashboard));
      fetched.set(sha256, bytes);
      // A failed fetch isn't kept, so the next drawing tries again.
      bytes.catch(() => fetched.delete(sha256));
    }
    return bytes;
  };
}

async function fetchFont(url: URL): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`a font file couldn't be fetched (HTTP ${response.status})`);
  const text = (await response.text()).trim();
  if (text.length > MAX_FONT_TEXT_LENGTH) throw new Error("a font file is larger than any font Tallied ships");
  try {
    return fromBase64(text);
  } catch {
    throw new Error("a font file isn't base64, as the build writes it");
  }
}
