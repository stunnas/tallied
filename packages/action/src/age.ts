// The freshness alarms' age rule: whether a data file's generatedAt is recent enough. It imports nothing, so this
// repo's own alarm (scripts/freshness.ts, run from a sparse checkout with nothing installed) can load it beside the
// Action's freshness command (freshness.ts).

/** How old the data file may be: a daily run, plus room for GitHub starting one late or skipping one. */
export const MAX_HOURS = 36;

/** How far ahead of now a data file may be dated and still count as just published, for clock drift. */
export const DRIFT_HOURS = 1;

export type Freshness =
  | { readonly ok: true; readonly hours: number }
  | { readonly ok: false; readonly problem: string };

/** Whether a data file generated at generatedAt is within maxHours of now. */
export function judgeAge(generatedAt: unknown, now: Date, maxHours = MAX_HOURS): Freshness {
  const at = typeof generatedAt === "string" ? Date.parse(generatedAt) : Number.NaN;
  if (!Number.isFinite(at)) return { ok: false, problem: "tallied.json has no readable generatedAt." };
  const hours = (now.getTime() - at) / 3_600_000;
  if (hours < -DRIFT_HOURS) return { ok: false, problem: "tallied.json's generatedAt is in the future." };
  if (hours > maxHours) {
    return {
      ok: false,
      problem: `tallied.json is ${Math.floor(hours)} hours old, more than ${maxHours}: the site's daily run hasn't published since. Check its Actions tab: the Tallied workflow may be turned off, or failing.`,
    };
  }
  // Up to an hour in the future passes, for clock drift; such a file was published just now.
  return { ok: true, hours: Math.max(0, hours) };
}
