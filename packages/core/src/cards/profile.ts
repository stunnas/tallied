// What the profile card shows, worked out from the data file over the past year: the 365 days ending on the day the
// file was made, the same year the trophies read (trophies/year.ts). render-cards draws these figures; it never reads
// the data file itself.
//
// - commits: non-merge commits in the year, as the Commit style card and the Committed trophy count them
//   (metrics/time-and-style.ts's commitStyle).
// - PRs merged and reviews: added up over the year, from the all-groups rows.
// - streak: the current streak, active days in a row up to the file's day.
// - languages: up to four by lines changed and Other, from languages.top (at most four, which the card's colors
//   allow; year.ts's CARD_LANGUAGES) and languages.minShare.
// - trophies: up to SHOWN_TROPHIES, as shownTrophies picks them, from cards.trophies when it names any.
// - login: a GitHub login, or it throws.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.

import { activityCounts, linesAndLanguages } from "../metrics/core-metrics.ts";
import { commitStyle, streaks } from "../metrics/time-and-style.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { GITHUB_LOGIN } from "../schema/fields.ts";
import { shownTrophies, trophies } from "../trophies/trophies.ts";
import { cardLanguageSettings, cardRepos, pastYear, withColor } from "./year.ts";

export interface ProfileFigures {
  readonly login: string;
  /** Non-merge commits in the past year. */
  readonly commits: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly streak: number;
  /** Each with its share and its color as year.ts's withColor gives it. */
  readonly languages: readonly {
    readonly name: string;
    readonly share: number;
    readonly color?: string;
    /** Set when tallied.yml picked the color (cards.languageColorOverrides). */
    readonly colorChosen?: true;
  }[];
  readonly trophies: readonly { readonly id: string; readonly name: string }[];
  readonly repos: { readonly public: number; readonly private?: number };
}

export function profileFigures(
  file: DataFile,
  config: Pick<ResolvedConfig, "languages"> & {
    readonly cards: Pick<ResolvedConfig["cards"], "trophies"> &
      Partial<Pick<ResolvedConfig["cards"], "languageColorOverrides">>;
  },
  login: string,
): ProfileFigures {
  // The login is outside text on the card: only a real GitHub login, so nothing else can reach it.
  if (!GITHUB_LOGIN.test(login)) throw new Error("the profile card's login isn't a GitHub login");
  const { from, to } = pastYear(file);
  const counts = activityCounts(file, { from, to });
  const languages = linesAndLanguages(file, cardLanguageSettings(config), { from, to }).languages;
  return {
    login,
    commits: commitStyle(file, { from, to }).commits,
    prsMerged: counts.prsMerged,
    reviews: counts.reviews,
    streak: streaks(file, { to }).current,
    languages: (languages ?? []).map(({ name, share }) =>
      withColor({ name, share }, config.cards.languageColorOverrides),
    ),
    trophies: shownTrophies(trophies(file), config.cards.trophies).map(({ id, name }) => ({ id, name })),
    repos: cardRepos(file),
  };
}
