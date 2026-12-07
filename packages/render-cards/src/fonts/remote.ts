// Downloading the fonts for other scripts (Arabic, Hebrew, Chinese, Japanese, Korean and emoji), which are too big to
// keep in the repo, so a run downloads one only when a card's text has a character no preset face covers and that font
// does. Which fonts there are and what each covers is remote-fonts.ts's, which the browser can load too; this file is
// the run's alone, on Node. Each file's size and SHA-256 are pinned at a google/fonts commit (fonts/remote.json); a
// download is used only when both match, and a cached copy is checked again each time it's read.

import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import manifest from "../../fonts/remote.json";
import { REMOTE_COMMIT, type RemoteFont, type RemoteSource } from "./remote-fonts.ts";

export {
  type Range,
  REMOTE_COMMIT,
  REMOTE_FONTS,
  type RemoteFont,
  type RemoteSource,
  remoteFont,
  remoteFor,
} from "./remote-fonts.ts";

/** Why `bytes` aren't `font`'s pinned file, or undefined when they are. */
export function remoteProblem(font: RemoteFont, bytes: Uint8Array): string | undefined {
  if (bytes.byteLength !== font.size) return `${font.family} is ${bytes.byteLength} bytes, not the pinned ${font.size}`;
  const hash = createHash("sha256").update(bytes).digest("hex");
  return hash === font.sha256 ? undefined : `${font.family} has SHA-256 ${hash}, not the pinned ${font.sha256}`;
}

/** The manifest's source repository as "owner/name", such as "google/fonts". */
const REPOSITORY = new URL(manifest.source.repository).pathname.replace(/^\/|\/$/g, "");

/** The address of `font`'s file at the pinned commit. */
export function remoteUrl(font: RemoteFont): string {
  return `https://raw.githubusercontent.com/${REPOSITORY}/${REMOTE_COMMIT}/ofl/${encodeURIComponent(font.folder)}/${encodeURIComponent(font.file)}`;
}

export interface GitHubSourceOptions {
  /**
   * A folder to keep checked downloads in, so a run fetches each font once. It should be the run's own, such as a
   * folder made inside the runner's temp folder, not one shared with other users.
   */
  readonly cacheDir: URL;
  /** How long one download may take, in ms. */
  readonly timeoutMs?: number;
  /** Tests stand in for the network. */
  readonly fetch?: (url: string, init: { signal: AbortSignal }) => Promise<Response>;
}

const isMissing = (error: unknown) => (error as { code?: unknown } | null)?.code === "ENOENT";
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The body of `response`, refusing it as soon as it passes `limit` bytes, so a wrong file can't fill memory. */
async function readCapped(response: Response, limit: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (reader === undefined) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new Error(`the download passed the pinned ${limit} bytes`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/**
 * Downloads remote fonts from google/fonts at the pinned commit, checking each against its pin. Each font is read,
 * checked or downloaded once for the source's life; a cached copy is used only when it's a regular file of the pinned
 * size whose SHA-256 matches.
 */
export function githubSource(options: GitHubSourceOptions): RemoteSource {
  const fetchFn = options.fetch ?? ((url, init) => fetch(url, init));
  const loaded = new Map<string, Promise<Uint8Array>>();

  async function cached(font: RemoteFont): Promise<Uint8Array | undefined> {
    const file = new URL(`${font.sha256}.ttf`, options.cacheDir);
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.size !== font.size) return undefined;
      const bytes = new Uint8Array(await readFile(file));
      return remoteProblem(font, bytes) === undefined ? bytes : undefined;
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw new Error(`reading the cached ${font.family} failed: ${messageOf(error)}`, { cause: error });
    }
  }

  async function download(font: RemoteFont): Promise<Uint8Array> {
    let bytes: Uint8Array;
    try {
      const response = await fetchFn(remoteUrl(font), {
        signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      // A compressed body's length isn't the file's, so the header is checked only for an uncompressed one.
      const length = Number(response.headers.get("content-length") ?? Number.NaN);
      if (response.headers.get("content-encoding") === null && Number.isFinite(length) && length !== font.size) {
        throw new Error(`the download is ${length} bytes, not the pinned ${font.size}`);
      }
      bytes = await readCapped(response, font.size);
    } catch (error) {
      throw new Error(`downloading ${font.family} failed: ${messageOf(error)}`, { cause: error });
    }
    const problem = remoteProblem(font, bytes);
    if (problem !== undefined) throw new Error(problem);
    await mkdir(options.cacheDir, { recursive: true });
    // Written whole under a name no one else uses, created fresh (so it can't follow a planted link), then renamed,
    // so a reader never sees half a file.
    const partial = new URL(
      `${font.sha256}.${process.pid}-${randomBytes(6).toString("hex")}.partial`,
      options.cacheDir,
    );
    try {
      await writeFile(partial, bytes, { flag: "wx" });
      await rename(partial, new URL(`${font.sha256}.ttf`, options.cacheDir));
    } catch (error) {
      // The write or rename's error is the one that explains what went wrong, so a failed clean-up doesn't replace it.
      await rm(partial, { force: true }).catch(() => undefined);
      throw new Error(`keeping the downloaded ${font.family} failed: ${messageOf(error)}`, { cause: error });
    }
    return bytes;
  }

  return {
    get(font) {
      let bytes = loaded.get(font.sha256);
      if (bytes === undefined) {
        bytes = (async () => (await cached(font)) ?? download(font))();
        loaded.set(font.sha256, bytes);
        // A failure is forgotten, so a later get tries again.
        bytes.catch(() => loaded.delete(font.sha256));
      }
      return bytes;
    },
  };
}
