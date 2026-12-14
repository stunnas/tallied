// The freshness alarm's check: fails when a Tallied site's published tallied.json is older than it should be.
// .github/workflows/freshness.yml runs it daily, so a failure makes GitHub email whoever last changed that workflow's
// schedule. It watches a site from this repo, outside the site's own repo, because the thing it catches, a stopped run,
// can't report itself: a workflow someone turned off (a stolen sign-in token with Actions write can) never runs at all.
//
// It reads only the public data file, with no token, and judges only its `generatedAt`. A daily run makes a new file
// each day, so a file more than MAX_HOURS old means at least one daily run didn't publish: the workflow is off, failing,
// or GitHub skipped it. A file it can't read, or that has no usable `generatedAt`, fails too.
//
// Usage: TALLIED_FRESHNESS_URL=https://<owner>.github.io/<repo>/tallied.json bun packages/action/scripts/freshness.ts

/** How old the data file may be: a daily run, plus room for GitHub starting one late or skipping one. */
export const MAX_HOURS = 36;

/** The largest data file read, in bytes; a real one is a few megabytes at most. Reading stops past it. */
export const MAX_BYTES = 16 * 1024 * 1024;

export type Freshness =
  | { readonly ok: true; readonly hours: number }
  | { readonly ok: false; readonly problem: string };

/** Whether a data file's text was generated within maxHours of now. */
export function freshness(text: string, now: Date, maxHours = MAX_HOURS): Freshness {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, problem: "tallied.json isn't JSON." };
  }
  const generatedAt =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as { generatedAt?: unknown }).generatedAt
      : undefined;
  const at = typeof generatedAt === "string" ? Date.parse(generatedAt) : Number.NaN;
  if (!Number.isFinite(at)) return { ok: false, problem: "tallied.json has no readable generatedAt." };
  const hours = (now.getTime() - at) / 3_600_000;
  if (hours < -1) return { ok: false, problem: "tallied.json's generatedAt is in the future." };
  if (hours > maxHours) {
    return {
      ok: false,
      problem: `tallied.json is ${Math.floor(hours)} hours old, more than ${maxHours}: the site's daily run hasn't published since. Check its Actions tab: the Tallied workflow may be turned off, or failing.`,
    };
  }
  return { ok: true, hours };
}

/** The data file's address, checked: a plain https address ending in tallied.json. */
export function siteAddress(value: string | undefined): URL | undefined {
  try {
    const url = new URL(value ?? "");
    const plain = url.protocol === "https:" && url.username === "" && url.password === "" && url.search === "";
    return plain && url.hash === "" && url.pathname.endsWith("/tallied.json") ? url : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the data file at url, up to MAX_BYTES, and judges it: any failure to read is a problem with its cause. */
export async function checkSite(url: URL, now: Date, fetcher: typeof fetch = fetch): Promise<Freshness> {
  let response: Response;
  try {
    response = await fetcher(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    return { ok: false, problem: `tallied.json couldn't be read: ${errorText(error)}.` };
  }
  if (!response.ok) return { ok: false, problem: `tallied.json answered ${response.status}.` };
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_BYTES) return { ok: false, problem: TOO_LARGE };
  let text: string;
  try {
    const read = await readCapped(response);
    if (read === undefined) return { ok: false, problem: TOO_LARGE };
    text = read;
  } catch (error) {
    return { ok: false, problem: `tallied.json stopped partway: ${errorText(error)}.` };
  }
  return freshness(text, now);
}

const TOO_LARGE = `tallied.json is larger than ${MAX_BYTES} bytes, more than a data file is.`;

/** The body as text, read until it ends or passes MAX_BYTES (then undefined, and the rest isn't read). */
async function readCapped(response: Response): Promise<string | undefined> {
  if (response.body === null) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

if (import.meta.main) {
  const url = siteAddress(process.env.TALLIED_FRESHNESS_URL);
  if (url === undefined) {
    console.error("TALLIED_FRESHNESS_URL isn't a plain https address of a tallied.json.");
    process.exit(1);
  }
  const result = await checkSite(url, new Date());
  if (!result.ok) {
    console.error(`${url.href}: ${result.problem}`);
    process.exit(1);
  }
  console.log(`${url.href} was published ${result.hours.toFixed(1)} hours ago, within ${MAX_HOURS}.`);
}
