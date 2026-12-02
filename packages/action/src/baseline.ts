// The `read` job's baseline: the data file this repo last deployed to GitHub Pages, whose settings are the approved
// ones. It's found through the Pages API (the job's token has `pages: read`), then fetched from the site, never from the
// tallied branch.
//
// Three outcomes. Found: the settings are the approved ones. Absent: there's no Pages site or no tallied.json yet, a
// first setup, so nothing counts as approved. Failed: anything else (an error status, a network error or timeout, a
// site that isn't HTTPS or a redirect off its host, a file over the size limit or one the data-file reader refuses).
// A failed baseline stops a run without approval, so a passing failure can't reset what was approved; the caller
// decides.

import { type DataFile, MAX_DATA_FILE_BYTES, readDataFile } from "@tallied/core";
import { DATA_FILE_PATH } from "./paths.ts";

export interface BaselineInput {
  /** GITHUB_API_URL, such as https://api.github.com. */
  readonly apiUrl: string;
  /** owner/repo, from GITHUB_REPOSITORY. */
  readonly repository: string;
  readonly token: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
  /** Added to the site's URL so the Pages cache can't serve a copy from before the last deploy. */
  readonly cacheKey?: string;
}

export type Baseline =
  | { readonly outcome: "found"; readonly file: DataFile }
  | { readonly outcome: "absent"; readonly reason: string }
  | { readonly outcome: "failed"; readonly reason: string };

export async function fetchBaseline(input: BaselineInput): Promise<Baseline> {
  const get = input.fetch ?? fetch;
  const timeout = input.timeoutMs ?? 30_000;
  const maxBytes = input.maxBytes ?? MAX_DATA_FILE_BYTES;

  let site: URL;
  try {
    const pages = await get(`${input.apiUrl}/repos/${input.repository}/pages`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${input.token}`,
        "x-github-api-version": "2022-11-28",
      },
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
    });
    if (pages.status === 404) return absent("this repo has no Pages site yet");
    if (!pages.ok) return failed(`the Pages API answered ${pages.status}`);
    const body: unknown = await pages.json();
    const htmlUrl = typeof body === "object" && body !== null ? (body as { html_url?: unknown }).html_url : undefined;
    if (typeof htmlUrl !== "string" || !htmlUrl.startsWith("https://")) {
      return failed("the Pages site has no HTTPS address: turn on Enforce HTTPS in Settings, then Pages");
    }
    site = new URL(htmlUrl.endsWith("/") ? htmlUrl : `${htmlUrl}/`);
  } catch (error) {
    return failed(`the Pages API ${requestError(error)}`);
  }

  try {
    const url = new URL(DATA_FILE_PATH, site);
    if (input.cacheKey !== undefined) url.searchParams.set("run", input.cacheKey);
    // The site is public; the token never goes to it.
    const response = await get(url, { redirect: "follow", signal: AbortSignal.timeout(timeout) });
    // A redirect may move within the site, never off its host or off HTTPS.
    const landed = new URL(response.url === "" ? url : response.url);
    if (landed.protocol !== "https:" || landed.host !== site.host) {
      await response.body?.cancel();
      return failed(`the site redirected ${DATA_FILE_PATH} off its HTTPS host`);
    }
    if (response.status === 404) return absent(`the site has no ${DATA_FILE_PATH} yet`);
    if (!response.ok) return failed(`the site answered ${response.status} for ${DATA_FILE_PATH}`);
    const text = await readCapped(response, maxBytes);
    if (text === undefined) return failed(`the deployed ${DATA_FILE_PATH} is over ${maxBytes} bytes`);
    const read = readDataFile(text);
    if (!read.ok) return failed(`the deployed ${DATA_FILE_PATH} doesn't pass the data-file reader`);
    return { outcome: "found", file: read.value };
  } catch (error) {
    return failed(`the site's ${DATA_FILE_PATH} ${requestError(error)}`);
  }
}

function absent(reason: string): Baseline {
  return { outcome: "absent", reason };
}

function failed(reason: string): Baseline {
  return { outcome: "failed", reason };
}

/** What went wrong with a request, by the error's name only: messages can carry URLs. */
function requestError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError") return "timed out";
  if (name === "SyntaxError") return "answer wasn't JSON";
  return `request failed (${name || "unknown error"})`;
}

/** The body as text, or undefined once it passes maxBytes, without reading further. */
async function readCapped(response: Response, maxBytes: number): Promise<string | undefined> {
  if (response.body === null) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) return undefined;
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
