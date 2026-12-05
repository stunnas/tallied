// What the profile card shows, worked out from the data file over the past year: the 365 days ending on the day the
// file was made, the same year the trophies read (trophies/year.ts). render-cards draws these figures; it never reads
// the data file itself.
//
// - commits, PRs merged and reviews: added up over the year, from the all-groups rows.
// - streak: the current streak, active days in a row up to the file's day.
// - languages: up to four by lines changed and Other, from languages.top (at most four, which the card's colors
//   allow) and languages.minShare.
// - trophies: up to SHOWN_TROPHIES, as shownTrophies picks them, from cards.trophies when it names any.
// - login: a GitHub login, or it throws.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.

import { addDays, generatedDay } from "../dates/day.ts";
import { activityCounts, linesAndLanguages } from "../metrics/core-metrics.ts";
import { CALENDAR_DAYS, streaks } from "../metrics/time-and-style.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { GITHUB_LOGIN } from "../schema/fields.ts";
import { shownTrophies, trophies } from "../trophies/trophies.ts";

/** The most languages the card shows before Other: it has five chart colors, four for languages and one for Other. */
export const PROFILE_LANGUAGES = 4;

export interface ProfileFigures {
  readonly login: string;
  readonly commits: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly streak: number;
  readonly languages: readonly { readonly name: string; readonly share: number }[];
  readonly trophies: readonly { readonly id: string; readonly name: string }[];
  readonly repos: { readonly public: number; readonly private?: number };
}

export function profileFigures(
  file: DataFile,
  config: Pick<ResolvedConfig, "languages"> & { readonly cards: Pick<ResolvedConfig["cards"], "trophies"> },
  login: string,
): ProfileFigures {
  // The login is outside text on the card: only a real GitHub login, so nothing else can reach it.
  if (!GITHUB_LOGIN.test(login)) throw new Error("the profile card's login isn't a GitHub login");
  const to = generatedDay(file);
  const from = addDays(to, -(CALENDAR_DAYS - 1));
  const counts = activityCounts(file, { from, to });
  const languages = linesAndLanguages(
    file,
    { top: Math.min(config.languages.top, PROFILE_LANGUAGES), minShare: config.languages.minShare },
    { from, to },
  ).languages;
  return {
    login,
    commits: counts.commits,
    prsMerged: counts.prsMerged,
    reviews: counts.reviews,
    streak: streaks(file, { to }).current,
    languages: (languages ?? []).map(({ name, share }) => ({ name, share })),
    trophies: shownTrophies(trophies(file), config.cards.trophies).map(({ id, name }) => ({ id, name })),
    repos: {
      public: file.repos.filter((repo) => repo.kind === "public").length,
      ...(file.privateRepos === undefined ? {} : { private: file.privateRepos }),
    },
  };
}
