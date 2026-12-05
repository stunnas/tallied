// What the profile card says, in every layout, worked out once from its figures: the words and numbers each layout
// draws, the color each language takes (shared/language-colors.ts), and the logo its legend mark uses.

import type { CardLook } from "../../card/render.tsx";
import type { ExtraColor } from "../../card/theme.ts";
import type { TitlePart } from "../shared/blocks.tsx";
import { type ShownLanguage, shownLanguages } from "../shared/languages.tsx";
import { count, plural } from "../shared/words.ts";

export interface ProfileFigures {
  /** The GitHub login the card is for, without "@". */
  readonly login: string;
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
  /** Public repos counted, and private ones only when the user publishes how many (private.showCount). */
  readonly repos: { readonly public: number; readonly private?: number };
}

/** Everything the card writes, worked out once. */
export interface Texts {
  /** The header's title: the login, isolated as outside text, between "@" and " · past year". */
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  readonly pills: readonly { readonly text: string; readonly outlined: boolean }[];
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
  return {
    title: [{ text: "@" }, { text: figures.login, isolate: true }, { text: " · past year" }],
    hero: count(figures.commits),
    heroCaption: `${figures.commits === 1 ? "commit" : "commits"} in the past year`,
    pills: [
      { text: plural(figures.prsMerged, "PR merged", "PRs merged"), outlined: false },
      { text: plural(figures.reviews, "review", "reviews"), outlined: false },
      { text: `${count(figures.streak)}-day streak`, outlined },
    ],
    figures: [
      { label: figures.commits === 1 ? "Commit" : "Commits", value: count(figures.commits) },
      { label: figures.prsMerged === 1 ? "PR merged" : "PRs merged", value: count(figures.prsMerged) },
      { label: figures.reviews === 1 ? "Review" : "Reviews", value: count(figures.reviews) },
      { label: "Current streak", value: plural(figures.streak, "day", "days") },
    ],
    languages: shown.languages,
    colors: shown.classes,
    trophies: figures.trophies.map((t) => t.name),
    meta: metaText(figures.repos),
  };
}

function metaText(repos: ProfileFigures["repos"]): string {
  return repos.private === undefined
    ? `${plural(repos.public, "public repo", "public repos")} · private work counted, not named`
    : `${plural(repos.public + repos.private, "repo", "repos")} · ${count(repos.private)} private, counted, not named`;
}
