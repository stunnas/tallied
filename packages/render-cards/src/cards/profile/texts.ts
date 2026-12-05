// What the profile card says, in every layout, worked out once from its figures: the words and numbers each layout
// draws, the chart color each language takes, and the logo its legend mark uses.

import type { ColorRole } from "../../card/theme.ts";
import { LANGUAGE_LOGOS, type LanguageLogo } from "../language-logos.ts";

export interface ProfileFigures {
  /** The GitHub login the card is for, without "@". */
  readonly login: string;
  readonly commits: number;
  readonly prsMerged: number;
  readonly reviews: number;
  /** The current streak, in days. */
  readonly streak: number;
  /** Up to four languages and Other, largest first and Other last, each with its share from 0 to 1. */
  readonly languages: readonly { readonly name: string; readonly share: number }[];
  /** The trophies to show, up to three, in order. */
  readonly trophies: readonly { readonly id: string; readonly name: string }[];
  /** Public repos counted, and private ones only when the user publishes how many (private.showCount). */
  readonly repos: { readonly public: number; readonly private?: number };
}

/** The chart colors: one per language in order, and the last always Other's. */
export const LANGUAGE_COLORS: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
const percent = (share: number) => (share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

/** A language's chart color: Other (core's OTHER_LANGUAGE, by name) always takes the last; the rest theirs in order. */
function chartColor(name: string, index: number): ColorRole {
  const last = LANGUAGE_COLORS.length - 1;
  return LANGUAGE_COLORS[name === "Other" ? last : Math.min(index, last - 1)] ?? "chart.5";
}

export interface ShownLanguage {
  /** The name, with any trademark symbol its logo's owner requires. */
  readonly name: string;
  readonly percent: string;
  /** Name and share together, as a legend writes them. */
  readonly text: string;
  readonly share: number;
  readonly color: ColorRole;
  readonly logo: LanguageLogo | undefined;
}

/** Everything the card writes, worked out once. */
export interface Texts {
  readonly loginBefore: string;
  readonly loginAfter: string;
  readonly wordmark: string;
  readonly hero: string;
  readonly heroCaption: string;
  readonly pills: readonly { readonly text: string; readonly outlined: boolean }[];
  /** The four figures, labelled, for the layouts that list them: Instrument's grid and Ledger's rows. */
  readonly figures: readonly { readonly label: string; readonly value: string }[];
  readonly languages: readonly ShownLanguage[];
  readonly trophies: readonly string[];
  readonly meta: string;
}

export function textsOf(figures: ProfileFigures): Texts {
  const outlined = figures.trophies.length === 0;
  // A language with no share draws nothing in the bar, so it's left out of the legend too, and colors stay in step.
  const shown = figures.languages.filter((l) => l.share > 0);
  return {
    loginBefore: "@",
    loginAfter: " · past year",
    wordmark: "tallied",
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
    languages: shown.map((l, i) => {
      const logo = Object.hasOwn(LANGUAGE_LOGOS, l.name) ? LANGUAGE_LOGOS[l.name] : undefined;
      // A trademark symbol the logo's owner requires follows the name, in the legend and the alt text alike.
      const name = `${l.name}${logo?.color === "own" ? (logo.mark ?? "") : ""}`;
      const share = percent(l.share);
      return { name, percent: share, text: `${name} ${share}`, share: l.share, color: chartColor(l.name, i), logo };
    }),
    trophies: figures.trophies.map((t) => t.name),
    meta: metaText(figures.repos),
  };
}

function metaText(repos: ProfileFigures["repos"]): string {
  return repos.private === undefined
    ? `${plural(repos.public, "public repo", "public repos")} · private work counted, not named`
    : `${plural(repos.public + repos.private, "repo", "repos")} · ${count(repos.private)} private, counted, not named`;
}
