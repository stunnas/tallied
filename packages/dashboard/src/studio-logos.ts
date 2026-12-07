// The language logos the Card studio draws cards with, fetched from the page's own site. The page's scripts carry no
// logo: each is its own file at dashboard/logos/<sha256>.json (scripts/build.ts), and a run publishes only those of the
// languages its data file names (packages/action/src/dashboard.ts). The build gives this script the list of which
// languages have a logo and each one's SHA-256 (LOGO_FILES); this fetches the logos of the data file's languages and
// checks each against its SHA-256, as studio-fonts.ts does a font, so a stale or cut-off file is refused rather than
// drawn. It's a check on the files beside this script, not against whoever deploys both.
import { type LanguageLogo, type LanguageLogoTable, sha256Hex } from "@tallied/render-cards";
import { onceBySha256 } from "./studio-cache.ts";

/** Far more than the largest logo (about 21 KB), so a larger response is refused before it's read as JSON. */
export const MAX_LOGO_BYTES = 256 * 1024;

/**
 * The logos of a data file's languages from `dashboard` (the page's folder), by language name: those `files` lists
 * (language name to SHA-256), each fetched once for the page's life and checked (studio-cache.ts). The promise rejects
 * when any can't be fetched or isn't the logo Tallied ships; a failed fetch isn't kept, so the next drawing tries again.
 */
export function logoSource(
  dashboard: URL,
  files: Readonly<Record<string, string>>,
  fetcher: typeof fetch = fetch,
): (languages: Iterable<string>) => Promise<LanguageLogoTable> {
  const logoBy = onceBySha256((sha256) => fetchLogo(new URL(`logos/${sha256}.json`, dashboard), sha256, fetcher));
  return async (languages) => {
    const entries = [...languages].flatMap((language) => {
      const sha256 = Object.hasOwn(files, language) ? files[language] : undefined;
      return sha256 === undefined ? [] : [logoBy(sha256).then((logo) => [language, logo] as const)];
    });
    return Object.fromEntries(await Promise.all(entries));
  };
}

async function fetchLogo(url: URL, sha256: string, fetcher: typeof fetch): Promise<LanguageLogo> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`a logo file couldn't be fetched (HTTP ${response.status})`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_LOGO_BYTES) throw new Error("a logo file is larger than any logo Tallied ships");
  if ((await sha256Hex(bytes)) !== sha256) {
    throw new Error("a logo file isn't the logo Tallied ships (its SHA-256 differs)");
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as LanguageLogo;
}

/** The build's list of which languages have a logo, by language name, with each one's SHA-256. */
export function logoFiles(): Readonly<Record<string, string>> {
  return JSON.parse(LOGO_FILES) as Record<string, string>;
}
