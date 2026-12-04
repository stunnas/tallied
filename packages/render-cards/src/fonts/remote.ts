// The fonts for other scripts (Arabic, Hebrew, Chinese, Japanese, Korean and emoji), which are too big to keep in the
// repo, so a run downloads one only when a card's text has a character no preset face covers and that font does.
// fonts/remote.json (scripts/remote-fonts.ts) lists them in fallback order with what each covers beyond the ones
// before it, and pins each file's size and SHA-256 at a google/fonts commit. A download is used only when both match,
// and a cached copy is checked again each time it's read.

import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import manifest from "../../fonts/remote.json";

type Range = readonly [min: number, defaultValue: number, max: number];

export interface RemoteFont {
  readonly family: string;
  readonly folder: string;
  readonly file: string;
  readonly size: number;
  readonly sha256: string;
  readonly gitBlob: string;
  readonly axes: Readonly<Record<string, Range>>;
  /** The code points it covers that no font before it covers, as [first, last] ranges in order. */
  readonly covers: readonly (readonly [number, number])[];
}

/** The google/fonts commit every remote font is pinned at. */
export const REMOTE_COMMIT: string = manifest.source.commit;

/** The remote fonts, in fallback order. */
export const REMOTE_FONTS = manifest.fonts as unknown as readonly RemoteFont[];

const BY_FAMILY = new Map(REMOTE_FONTS.map((font) => [font.family, font]));

export function remoteFont(family: string): RemoteFont | undefined {
  return BY_FAMILY.get(family);
}

/** The first remote font that covers `codePoint`, or undefined when none does. */
export function remoteFor(codePoint: number): RemoteFont | undefined {
  for (const font of REMOTE_FONTS) {
    let low = 0;
    let high = font.covers.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const range = font.covers[mid];
      if (range === undefined) break;
      if (codePoint < range[0]) high = mid - 1;
      else if (codePoint > range[1]) low = mid + 1;
      else return font;
    }
  }
  return undefined;
}

/** Where a run gets a remote font's bytes. Tests stand in their own. */
export interface RemoteSource {
  get(font: RemoteFont): Promise<Uint8Array>;
}

/** Why `bytes` aren't `font`'s pinned file, or undefined when they are. */
export function remoteProblem(font: RemoteFont, bytes: Uint8Array): string | undefined {
  if (bytes.byteLength !== font.size) return `${font.family} is ${bytes.byteLength} bytes, not the pinned ${font.size}`;
  const hash = createHash("sha256").update(bytes).digest("hex");
  return hash === font.sha256 ? undefined : `${font.family} has SHA-256 ${hash}, not the pinned ${font.sha256}`;
}

/** The address of `font`'s file at the pinned commit. */
export function remoteUrl(font: RemoteFont): string {
  return `https://raw.githubusercontent.com/google/fonts/${REMOTE_COMMIT}/ofl/${font.folder}/${encodeURIComponent(font.file)}`;
}

export interface GitHubSourceOptions {
  /** A folder to keep checked downloads in, such as the runner's temp folder, so a run fetches each font once. */
  readonly cacheDir: URL;
  /** How long one download may take, in ms. */
  readonly timeoutMs?: number;
  /** Tests stand in for the network. */
  readonly fetch?: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
}

/** Downloads remote fonts from google/fonts at the pinned commit, checking each against its pin. */
export function githubSource(options: GitHubSourceOptions): RemoteSource {
  const fetchFn = options.fetch ?? ((url, init) => fetch(url, init));
  return {
    async get(font) {
      const cached = new URL(`${font.sha256}.ttf`, options.cacheDir);
      try {
        const bytes = new Uint8Array(await readFile(cached));
        if (remoteProblem(font, bytes) === undefined) return bytes;
      } catch {
        // Not cached yet.
      }
      const response = await fetchFn(remoteUrl(font), { signal: AbortSignal.timeout(options.timeoutMs ?? 120_000) });
      if (!response.ok) throw new Error(`downloading ${font.family} failed: HTTP ${response.status}`);
      const length = Number(response.headers.get("content-length") ?? Number.NaN);
      if (Number.isFinite(length) && length !== font.size) {
        throw new Error(`${font.family}'s download is ${length} bytes, not the pinned ${font.size}`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const problem = remoteProblem(font, bytes);
      if (problem !== undefined) throw new Error(problem);
      await mkdir(options.cacheDir, { recursive: true });
      // Written whole under a temporary name, then renamed, so a reader never sees half a file.
      const partial = new URL(`${font.sha256}.partial`, options.cacheDir);
      await writeFile(partial, bytes);
      await rename(partial, cached);
      return bytes;
    },
  };
}
