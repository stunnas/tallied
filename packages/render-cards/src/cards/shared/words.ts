// How cards write numbers and names: counts with thousands separators, plurals, shares as whole percents, large counts
// in short form, the repos a card counts, clock hours and weekdays, and ranges. The dashboard words its figures with
// these too, so a number beside a card reads as it does on the card.

export const count = (n: number) => n.toLocaleString("en-US");

export const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** A share from 0 to 1 as a whole percent; a share above 0 but under half a percent is "<1%". */
export const percent = (share: number) => (share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

/**
 * A count in short form: as it is under 1,000, then in thousands ("84.2k") or millions ("1.3M") to one decimal, the
 * ".0" dropped ("12k"). A count that rounds up to the next unit takes it ("999,960" is "1M", not "1000k").
 */
export function compact(n: number): string {
  if (n < 1000) return count(n);
  const short = (value: number, unit: string) => `${Number.parseFloat(value.toFixed(1))}${unit}`;
  if (Math.round(n / 100) < 10_000) return short(n / 1000, "k");
  return short(n / 1_000_000, "M");
}

/**
 * The repos a card counts, as its meta line says them: the public ones by number, and the private ones by number only
 * when private.showCount publishes it, never by name. The alt text passes a comma as `separator`, since a screen reader
 * may read "·" aloud.
 */
export function reposText(repos: { readonly public: number; readonly private?: number }, separator = " · "): string {
  return repos.private === undefined
    ? `${plural(repos.public, "public repo", "public repos")}${separator}private work counted, not named`
    : `${plural(repos.public + repos.private, "repo", "repos")}${separator}${count(repos.private)} private, counted, not named`;
}

/** An hour of the day as a clock reads it: "12 am", "9 pm". */
export const clockHour = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "am" : "pm"}`;

/** A range as its upper end: "< 4 h", "< 24 h", "< 3 d"; "30 d+" for the last, with no end; "—" for none. */
export function upTo(range: { readonly fromHours: number; readonly toHours: number | undefined } | undefined): string {
  if (range === undefined) return "—";
  const days = (hours: number) => `${Math.round(hours / 24)} d`;
  if (range.toHours === undefined) return `${days(range.fromHours)}+`;
  return range.toHours <= 24 ? `< ${range.toHours} h` : `< ${days(range.toHours)}`;
}

/** A range as its upper end: "< 50"; "5,001+" for the last, with no end; "—" for none. */
export function below(range: { readonly from: number; readonly to: number | undefined } | undefined): string {
  if (range === undefined) return "—";
  return range.to === undefined ? `${count(range.from)}+` : `< ${count(range.to + 1)}`;
}

/** The weekdays in core's order (byWeekday and busiestWeekday count from Monday). */
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/**
 * The public and private shares of commits, as percentages that add up to 100: the public share rounded, the private
 * share what's left; a side with some commits that rounds to none reads "<1%". Dashes with no commits.
 */
export function shares(publicCommits: number, privateCommits: number): [string, string] {
  const total = publicCommits + privateCommits;
  if (total === 0) return ["—", "—"];
  const pub = Math.round((publicCommits / total) * 100);
  const text = (n: number, commits: number) => (commits > 0 && n === 0 ? "<1%" : `${n}%`);
  return [text(pub, publicCommits), text(100 - pub, privateCommits)];
}

/** Minutes as hours and minutes, rounded first: "1h 34m", or minutes alone under an hour; `spaced`, "1 h 34 m". */
export function duration(minutes: number, spaced = false): string {
  const m = Math.round(minutes);
  const unit = (n: number, u: string) => (spaced ? `${n} ${u}` : `${n}${u}`);
  if (m < 60) return unit(m, "m");
  return m % 60 === 0 ? unit(Math.floor(m / 60), "h") : `${unit(Math.floor(m / 60), "h")} ${unit(m % 60, "m")}`;
}
