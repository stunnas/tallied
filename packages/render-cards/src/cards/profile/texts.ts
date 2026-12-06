// What the profile card says, in every layout, worked out once from its figures: the words and numbers each layout
// draws, the color each language takes (shared/language-colors.ts), and the logo its legend mark uses.

import type { CardLook } from "../../card/render.tsx";
import type { ExtraColor } from "../../card/theme.ts";
import type { TitlePart } from "../shared/blocks.tsx";
import { type ShownLanguage, shownLanguages } from "../shared/languages.tsx";
import { onlyText, type ReposOrScope, scopePhrase } from "../shared/scope.ts";
import { count, plural, reposText } from "../shared/words.ts";

interface ProfileCounts {
  /** The GitHub login the card is for, without "@". */
  readonly login: string;
  /** Non-merge commits in the past year: core skips merges, as the alt text says. */
  readonly commits: number;
  readonly prsMerged: number;
  readonly reviews: number;
  /** The current streak, in days. */
  readonly streak: number;
  /**
   * Up to four languages and Other, largest first and Other last, each with its share from 0 to 1 and, where it has
   * one, its color: tallied.yml's pick (colorChosen), or else GitHub's.
   */
  readonly languages: readonly {
    readonly name: string;
    readonly share: number;
    readonly color?: string;
    /** Set when tallied.yml picked the color, which is then used in place of the one the card would pick. */
    readonly colorChosen?: true;
  }[];
  /** The trophies to show, up to three, in order. */
  readonly trophies: readonly { readonly id: string; readonly name: string }[];
}

/**
 * The figures. On a card over all groups: public repos counted, private ones only when the user publishes how many
 * (private.showCount), and contributions elsewhere in the past year (core's cards/year.ts elsewhereIn: work in
 * private repos no source reads, a count only, left out when there was none). A scoped card names its group or repo
 * instead (shared/scope.ts), and has neither.
 */
export type ProfileFigures = ProfileCounts &
  (
    | (Extract<ReposOrScope, { readonly scope?: undefined }> & { readonly elsewhere?: number | undefined })
    | (Extract<ReposOrScope, { readonly scope: unknown }> & { readonly elsewhere?: undefined })
  );

/** Everything the card writes, worked out once. */
export interface Texts {
  /** The header's title: the login, isolated as outside text, between "@" and " · past year". */
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's pills; `elsewhere` marks the one for contributions elsewhere, which the alt text says in its own words. */
  readonly pills: readonly { readonly text: string; readonly outlined: boolean; readonly elsewhere?: true }[];
  /** The four figures, labelled, for the layouts that list them: Instrument's grid and Ledger's rows. */
  readonly figures: readonly { readonly label: string; readonly value: string }[];
  readonly languages: readonly ShownLanguage[];
  /** The color classes the languages' colors need in the card's style. */
  readonly colors: readonly ExtraColor[];
  readonly trophies: readonly string[];
  readonly meta: string;
}

export function textsOf(figures: ProfileFigures, look: CardLook): Texts {
  const outlined = figures.trophies.length === 0;
  const shown = shownLanguages(figures.languages, look);
  // A scoped card names its scope beside its commit total, where a quick look reads it.
  const where = figures.scope === undefined ? undefined : `in ${scopePhrase(figures.scope)}`;
  return {
    title: [{ text: "@" }, { text: figures.login, isolate: true }, { text: " · past year" }],
    hero: count(figures.commits),
    heroCaption: `${figures.commits === 1 ? "commit" : "commits"} ${where ?? "in the past year"}`,
    pills: [
      { text: plural(figures.prsMerged, "PR merged", "PRs merged"), outlined: false },
      { text: plural(figures.reviews, "review", "reviews"), outlined: false },
      { text: `${count(figures.streak)}-day streak`, outlined },
      // Work no source reads is drawn outlined, apart from what the run reads, in Signal's pills.
      ...(look.layout === "signal" && figures.elsewhere !== undefined
        ? [{ text: `${count(figures.elsewhere)} elsewhere`, outlined: true, elsewhere: true as const }]
        : []),
    ],
    figures: [
      {
        label: `${figures.commits === 1 ? "Commit" : "Commits"}${where === undefined ? "" : ` ${where}`}`,
        value: count(figures.commits),
      },
      { label: figures.prsMerged === 1 ? "PR merged" : "PRs merged", value: count(figures.prsMerged) },
      { label: figures.reviews === 1 ? "Review" : "Reviews", value: count(figures.reviews) },
      { label: "Current streak", value: plural(figures.streak, "day", "days") },
    ],
    languages: shown.languages,
    colors: shown.classes,
    trophies: figures.trophies.map((t) => t.name),
    meta:
      figures.scope !== undefined
        ? onlyText(figures.scope)
        : look.layout !== "signal" && figures.elsewhere !== undefined
          ? `${reposText(figures.repos)} · ${plural(figures.elsewhere, "contribution", "contributions")} elsewhere`
          : reposText(figures.repos),
  };
}
