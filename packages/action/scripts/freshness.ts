// The freshness alarm: fails when a Tallied site's published tallied.json is older than it should be, so GitHub emails
// whoever last changed .github/workflows/freshness.yml's schedule. It watches a site from this repo, outside the site's
// own repo, because the thing it catches, a stopped run, can't report itself: a workflow someone turned off (a stolen
// sign-in token with Actions write can) never runs at all, so nothing in that repo fails.
//
// It reads only the public data file, with no token, and judges only its `generatedAt`. A daily run makes a new file
// each day, so a file more than MAX_HOURS old means at least one daily run didn't publish: the workflow is off, failing,
// or GitHub skipped it.
//
// Usage: TALLIED_FRESHNESS_URL=https://<owner>.github.io/<repo>/tallied.json bun packages/action/scripts/freshness.ts

/** How old the data file may be: a daily run, plus room for GitHub starting one late or skipping one. */
export const MAX_HOURS = 36;

/** The most of the data file read: generatedAt is near its start, and the file is at most a few megabytes. */
const MAX_BYTES = 16 * 1024 * 1024;

export type Freshness =
  | { readonly ok: true; readonly hours: number }
  | { readonly ok: false; readonly problem: string };

/** Whether a data file's text was generated within maxHours of now. */
export function freshness(text: string, now: Date, maxHours = MAX_HOURS): Freshness {
  let generatedAt: unknown;
  try {
    generatedAt = (JSON.parse(text) as { generatedAt?: unknown }).generatedAt;
  } catch {
    return { ok: false, problem: "tallied.json isn't JSON." };
  }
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

if (import.meta.main) {
  const url = siteAddress(process.env.TALLIED_FRESHNESS_URL);
  if (url === undefined) {
    console.error("TALLIED_FRESHNESS_URL isn't a plain https address of a tallied.json.");
    process.exit(1);
  }
  let text: string;
  try {
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      console.error(`${url.href} answered ${response.status}.`);
      process.exit(1);
    }
    text = await response.text();
  } catch {
    console.error(`${url.href} couldn't be read.`);
    process.exit(1);
  }
  const result =
    text.length > MAX_BYTES
      ? { ok: false as const, problem: "tallied.json is larger than read." }
      : freshness(text, new Date());
  if (!result.ok) {
    console.error(`${url.href}: ${result.problem}`);
    process.exit(1);
  }
  console.log(`${url.href} was published ${result.hours.toFixed(1)} hours ago, within ${MAX_HOURS}.`);
}
