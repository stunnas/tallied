// Made-up figures for the examples gallery (gallery.ts): one invented account's year, consistent across cards, so the
// gallery shows no one's real activity and a reader comparing two cards finds the same numbers (gallery.test.ts
// checks the sums that cross cards). They're kept apart
// from the card tests' figures on purpose: changing the gallery never changes what the tests check.
//
// The year: 1,284 commits, merges skipped (1,330 with the 46 merges, which hours and weekdays count); 96 PRs opened
// and 88 merged; 141 reviews; 183,200 lines changed; 12 repos with activity, 9 public and 3 private.

import type { ActivityFigures } from "../cards/activity.tsx";
import type { CommitStyleFigures } from "../cards/commit-style.tsx";
import type { LanguagesFigures } from "../cards/languages.tsx";
import type { ProfileFigures } from "../cards/profile.tsx";
import type { ProjectsFigures } from "../cards/projects.tsx";
import type { PullRequestsFigures } from "../cards/pull-requests.tsx";
import type { RhythmFigures } from "../cards/rhythm.tsx";
import type { SplitFigures } from "../cards/split.tsx";

const TIMEZONE = "America/New_York";
const REPOS = { public: 9, private: 3 } as const;

/** A shape scaled to add up to `total` exactly, by largest remainder (ties to the earlier index). */
export function scaled(shape: readonly number[], total: number): number[] {
  const sum = shape.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new Error("A shape to scale needs a positive sum");
  const exact = shape.map((v) => (v * total) / sum);
  const out = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const short = total - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < short; k++) {
    const i = order[k]?.[1];
    if (i !== undefined) out[i] = (out[i] ?? 0) + 1;
  }
  return out;
}

/** Every index holding the largest value; none when every value is 0, as core's busiestOf does. */
export function busiest(counts: readonly number[]): number[] {
  const most = Math.max(0, ...counts);
  if (most === 0) return [];
  return counts.flatMap((v, i) => (v === most ? [i] : []));
}

const HOURS = scaled([2, 1, 0, 0, 0, 0, 0, 1, 4, 8, 10, 9, 6, 8, 10, 9, 7, 6, 6, 9, 12, 14, 9, 4], 1330);
const WEEKDAYS = scaled([40, 52, 46, 44, 30, 8, 7], 1330);
const PUBLIC_HOURS = scaled([1, 0, 0, 0, 0, 0, 0, 1, 2, 5, 6, 6, 4, 5, 6, 5, 4, 3, 4, 7, 9, 10, 6, 3], 820);
/** The rest of each hour, so the two sides add up to the Rhythm card's hours, hour by hour. */
const PRIVATE_HOURS = HOURS.map((h, i) => h - (PUBLIC_HOURS[i] ?? 0));

export const PROFILE: ProfileFigures = {
  login: "example",
  commits: 1284,
  prsMerged: 88,
  reviews: 141,
  streak: 23,
  languages: [
    { name: "TypeScript", share: 0.46 },
    { name: "Rust", share: 0.21 },
    { name: "Go", share: 0.12 },
    { name: "Python", share: 0.09 },
    { name: "Other", share: 0.12 },
  ],
  trophies: [
    { id: "night-owl", name: "Night Owl" },
    { id: "every-day-of-the-week", name: "Every Day of the Week" },
    { id: "full-tally", name: "Full Tally" },
  ],
  repos: REPOS,
};

export const LANGUAGES: LanguagesFigures = {
  languages: [
    { name: "TypeScript", share: 0.46, lines: 84_200 },
    { name: "Rust", share: 0.21, lines: 38_500 },
    { name: "Go", share: 0.12, lines: 22_000 },
    { name: "Python", share: 0.09, lines: 16_500 },
    { name: "Other", share: 0.12, lines: 22_000 },
  ],
  count: 7,
  lines: 183_200,
};

/**
 * 53 weeks from Monday 1 December 2025, by active days. The last week is this week so far (2 days), after three full
 * weeks: the 23-day current streak. Weeks 10 to 14 are full, with 6 days of week 15 after them: the 41-day longest.
 * Weeks 30 to 35 are a quiet summer.
 */
const ACTIVE_DAYS = Array.from({ length: 53 }, (_, i) => {
  if (i === 52) return 2;
  if (i >= 49) return 7;
  if (i >= 10 && i <= 14) return 7;
  if (i === 15) return 6;
  if (i >= 30 && i <= 35) return i % 3;
  return [5, 4, 3, 5, 4, 2, 5][i % 7] ?? 0;
});

export const ACTIVITY: ActivityFigures = {
  streak: 23,
  longest: 41,
  activeDays: ACTIVE_DAYS.reduce((a, b) => a + b, 0),
  weeks: ACTIVE_DAYS.map((activeDays, i) => ({
    monday: new Date(Date.UTC(2025, 11, 1 + i * 7)).toISOString().slice(0, 10),
    activeDays,
    elsewhereDays: 0,
  })),
  timezone: TIMEZONE,
};

export const RHYTHM: RhythmFigures = {
  byHour: HOURS,
  byWeekday: WEEKDAYS,
  busiestHour: busiest(HOURS)[0] ?? 0,
  busiestWeekday: busiest(WEEKDAYS)[0] ?? 0,
  sessions: 312,
  averageMinutes: 100,
  sessionGapMinutes: 120,
  timezone: TIMEZONE,
};

export const PULL_REQUESTS: PullRequestsFigures = {
  opened: 96,
  merged: 88,
  closed: 5,
  mergeTime: { fromHours: 4, toHours: 24 },
  reviews: 141,
  commentsPerReview: 2.4,
  waitTime: { kind: "response", range: { fromHours: 0, toHours: 1 } },
  repos: { public: 6, private: 3 },
};

export const COMMIT_STYLE: CommitStyleFigures = {
  commits: 1284,
  typicalSize: { from: 10, to: 49 },
  types: [
    { type: "feat", share: 0.34 },
    { type: "fix", share: 0.27 },
    { type: "refactor", share: 0.14 },
    { type: "ci", share: 0.11 },
  ],
  other: 0.14,
  conventionalShare: 0.84,
  subjectLength: { from: 30, to: 49 },
  smallShare: 0.61,
  smallLines: 50,
};

export const PROJECTS: ProjectsFigures = {
  reposActive: 9,
  active: 7,
  quiet: 2,
  quietAfterDays: 180,
  stars: 1210,
  followers: 214,
  releases: 14,
  testShare: 0.31,
  top: [
    { name: "example/tally-marks", stars: 934, releases: 6 },
    { name: "example/ferrule", stars: 264, releases: 1 },
    { name: "example/dotfiles", stars: 12, releases: 0 },
  ],
  repos: REPOS,
};

export const SPLIT: SplitFigures = {
  public: {
    commits: 796,
    lines: 98_400,
    prsMerged: 71,
    reviews: 98,
    topLanguage: "TypeScript",
    byHour: PUBLIC_HOURS,
    busiestHours: busiest(PUBLIC_HOURS),
  },
  private: {
    commits: 488,
    lines: 84_800,
    prsMerged: 17,
    reviews: 43,
    topLanguage: "Go",
    byHour: PRIVATE_HOURS,
    busiestHours: busiest(PRIVATE_HOURS),
  },
  timezone: TIMEZONE,
  repos: REPOS,
};
