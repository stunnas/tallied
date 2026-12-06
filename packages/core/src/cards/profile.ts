// What the profile card shows, worked out from the data file over the past year: the 365 days ending on the day the
// file was made, the same year the trophies read (trophies/year.ts). render-cards draws these figures; it never reads
// the data file itself.
//
// - commits: non-merge commits in the year, as the Commit style card and the Committed trophy count them
//   (metrics/time-and-style.ts's commitStyle).
// - PRs merged and reviews: added up over the year, from the all-groups rows.
// - streak: the current streak, active days in a row up to the file's day, counting days active only in contributions
//   elsewhere on a card over all groups.
// - languages: up to four by lines changed and Other, from languages.top (at most four, which the card's colors
//   allow; year.ts's CARD_LANGUAGES) and languages.minShare.
// - trophies: up to SHOWN_TROPHIES, as shownTrophies picks them, from cards.trophies when it names any.
// - login: a GitHub login, or it throws.
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.
// - elsewhere: the year's contributions elsewhere (year.ts's elsewhereIn), on a card over all groups, left out when none.
//
// With a scope (cards/scope.ts), commits, PRs merged, reviews, the streak and languages count only that group or repo;
// trophies, which the whole account earns, are left out, and repos is undefined, since the card names its scope;
// contributions elsewhere, which no group or repo owns, are left out too.

import { activityCounts, linesAndLanguages } from "../metrics/core-metrics.ts";
import { commitStyle, streaks } from "../metrics/time-and-style.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { GITHUB_LOGIN } from "../schema/fields.ts";
import { shownTrophies, trophies } from "../trophies/trophies.ts";
import { type CardScope, type ScopeLabel, scopeLabel, scopeTarget } from "./scope.ts";
import { cardLanguageSettings, cardRepos, elsewhereIn, pastYear, withColor } from "./year.ts";

interface ProfileCounts {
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
}

/** The repos counted on a card over all groups; a scoped card names its group or repo instead. */
export type ProfileFigures = ProfileCounts &
  (
    | {
        readonly scope?: undefined;
        readonly repos: { readonly public: number; readonly private?: number };
        /** Contributions elsewhere in the past year (cards/year.ts's elsewhereIn), when there were any. */
        readonly elsewhere?: number | undefined;
      }
    | { readonly scope: ScopeLabel; readonly repos?: undefined }
  );

export function profileFigures(
  file: DataFile,
  config: Pick<ResolvedConfig, "languages"> & {
    readonly cards: Pick<ResolvedConfig["cards"], "trophies"> &
      Partial<Pick<ResolvedConfig["cards"], "languageColorOverrides">>;
  },
  login: string,
  scope?: CardScope,
): ProfileFigures {
  // The login is outside text on the card: only a real GitHub login, so nothing else can reach it.
  if (!GITHUB_LOGIN.test(login)) throw new Error("the profile card's login isn't a GitHub login");
  const { from, to } = pastYear(file);
  const target = scopeTarget(scope);
  const counts = activityCounts(file, { from, to, ...target });
  const elsewhere = elsewhereIn(file, { from, to }, scope !== undefined);
  const languages = linesAndLanguages(file, cardLanguageSettings(config), { from, to, ...target }).languages;
  const figures = {
    login,
    commits: commitStyle(file, { from, to, ...target }).commits,
    prsMerged: counts.prsMerged,
    reviews: counts.reviews,
    streak: streaks(file, { to, ...target }, elsewhere.days).current,
    languages: (languages ?? []).map(({ name, share }) =>
      withColor({ name, share }, config.cards.languageColorOverrides),
    ),
    trophies:
      scope === undefined
        ? shownTrophies(trophies(file), config.cards.trophies).map(({ id, name }) => ({ id, name }))
        : [],
  };
  return scope === undefined
    ? {
        ...figures,
        repos: cardRepos(file),
        ...(elsewhere.contributions > 0 ? { elsewhere: elsewhere.contributions } : {}),
      }
    : { ...figures, scope: scopeLabel(file, scope) };
}
