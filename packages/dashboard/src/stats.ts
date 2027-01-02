// What the Overview shows, worked out from the deployed data file with core's own figures, so every number matches the
// card it sits beside: each fact is one of the card's own labelled figures (render-cards' shared/figures.ts), so its
// label and wording are the card's, and each tab is named by the card's own title. None of these figures needs
// tallied.yml, which isn't published: the hero, the deck and the trophies use only what the data file holds. The
// Languages tab shows its card alone, since its figures depend on tallied.yml's language settings.

import {
  activityFigures,
  type CARD_NAMES,
  commitStyleFigures,
  type DataFile,
  type ProjectsFigures,
  projectsFigures,
  pullRequestsFigures,
  rhythmFigures,
  splitFigures,
  TROPHY_GUIDE,
  type Trophy,
  type TrophyCard,
  trophies,
} from "@tallied/core";
import {
  activityFigureList,
  commitStyleFigureList,
  pickFigures,
  projectsFigureList,
  pullRequestsFigureList,
  rhythmFigureList,
  splitFigureList,
} from "@tallied/render-cards/figures";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { trophyAbout, trophyTileFigures } from "@tallied/render-cards/trophy-figures";
import { count, plural, reposText } from "@tallied/render-cards/words";
import { listed } from "./settings-labels.ts";

/** One labelled figure, as the Overview shows it. */
export interface Fact {
  readonly label: string;
  readonly value: string;
}

/** The top of the Overview: the year's commits, what they were spread over, and four figures beside them. */
export interface Hero {
  readonly commits: string;
  readonly repos: string;
  readonly facts: readonly Fact[];
}

/** A tab of the stat deck: a card, by its file name under cards/, and the figures shown beside it. */
export interface DeckTab {
  readonly card: Exclude<(typeof CARD_NAMES)[number], "profile"> | "split";
  readonly name: string;
  readonly facts: readonly Fact[];
}

/** One trophy as the Trophies tab shows it: its tile under cards/trophies/, its card, and its level. */
export interface TrophyEntry {
  readonly id: string;
  /** The card it belongs to. */
  readonly card: TrophyCard;
  readonly earned: boolean;
  /** "Level 4 of 5", "Earned", "Not yet", or, for one a setting withholds, "Needs a setting". */
  readonly label: string;
  /** Its tile's alt text: what the trophy is and how it's earned, as the tile says it, then its label. */
  readonly alt: string;
}

/** A trophy's level as the line under its tile says it: "Level 4 of 5", "Earned", or "Not yet". */
export function levelLabel(level: number, maxLevel: number): string {
  if (level === 0) return "Not yet";
  return maxLevel === 1 ? "Earned" : `Level ${level} of ${maxLevel}`;
}

/**
 * A trophy's level in words, as its tile and Settings' trophy shelf say it: "Level 4 of 5", "Earned", "Not yet", or,
 * for one a setting withholds, "Needs a setting".
 */
export const trophyLevel = (trophy: Pick<Trophy, "level" | "maxLevel" | "withheld">): string =>
  trophy.withheld.length > 0 ? "Needs a setting" : levelLabel(trophy.level, trophy.maxLevel);

/** Every trophy, earned or not, in core's order, as the run draws its tiles: from core's own reading of the file. */
export function trophyEntries(file: DataFile): TrophyEntry[] {
  return trophies(file).map((trophy) => {
    const label = trophyLevel(trophy);
    const guide = TROPHY_GUIDE.find((g) => g.id === trophy.id);
    const about = guide === undefined ? trophy.name : trophyAbout(trophyTileFigures(guide, trophy.level));
    return {
      id: trophy.id,
      card: trophy.card,
      earned: trophy.level > 0,
      label,
      alt: `${about}. ${label}.`,
    };
  });
}

export function hero(file: DataFile): Hero {
  const prs = pullRequestsFigureList(pullRequestsFigures(file));
  const activity = activityFigureList(activityFigures(file));
  return {
    commits: count(commitStyleFigures(file).commits),
    repos: reposText(allProjects(file).repos),
    facts: [
      ...pickFigures(prs, ["Pull requests merged", "Reviews given"]),
      ...pickFigures(activity, ["Current streak", "Active days"]),
    ],
  };
}

/** The Projects figures over every repo; core types them with a scope's too, which a call without one never returns. */
function allProjects(file: DataFile): Extract<ProjectsFigures, { readonly scope?: undefined }> {
  const figures = projectsFigures(file);
  if (figures.scope !== undefined) throw new Error("projectsFigures gave scoped figures for no scope.");
  return figures;
}

/** The deck's card tabs, in the Overview's order, each with three of its card's figures. The Split card's tab shows
 * only where `split` is true. */
export function deck(file: DataFile, split: boolean): DeckTab[] {
  const tabs: DeckTab[] = [
    {
      card: "activity",
      name: CARD_TITLES.activity,
      facts: pickFigures(activityFigureList(activityFigures(file)), [
        "Current streak",
        "Longest streak",
        "Active days",
      ]),
    },
    {
      card: "rhythm",
      name: CARD_TITLES.rhythm,
      facts: pickFigures(rhythmFigureList(rhythmFigures(file)), ["Busiest hour", "Busiest day", "Sessions"]),
    },
    { card: "languages", name: CARD_TITLES.languages, facts: [] },
    {
      card: "pull-requests",
      name: CARD_TITLES["pull-requests"],
      facts: pickFigures(pullRequestsFigureList(pullRequestsFigures(file)), [
        "Pull requests merged",
        "Pull requests opened",
        "Median time to merge",
      ]),
    },
    {
      card: "commit-style",
      name: CARD_TITLES["commit-style"],
      facts: pickFigures(commitStyleFigureList(commitStyleFigures(file)), [
        "Conventional messages",
        "Typical commit, lines",
        "Small commits",
      ]),
    },
    {
      card: "projects",
      name: CARD_TITLES.projects,
      facts: pickFigures(projectsFigureList(allProjects(file)), ["Repos with activity", "Stars", "Releases"]),
    },
  ];
  if (split) tabs.push({ card: "split", name: CARD_TITLES.split, facts: splitFigureList(splitFigures(file)) });
  return tabs;
}

/** How old the data is, as the status line says it, from its generatedAt and now. */
export function freshness(generatedAt: string, now: Date): { readonly text: string; readonly stale: boolean } {
  const ms = now.getTime() - new Date(generatedAt).getTime();
  if (!Number.isFinite(ms)) return { text: "Data date unknown", stale: true };
  const hours = Math.max(0, Math.floor(ms / 3_600_000));
  const daysOld = Math.floor(hours / 24);
  const text =
    hours < 1
      ? "Updated less than an hour ago"
      : hours < 24
        ? `Updated ${plural(hours, "hour", "hours")} ago`
        : `Updated ${plural(daysOld, "day", "days")} ago`;
  // The run is daily; two days without one means at least one was missed.
  return { text, stale: hours >= 48 };
}

/** The groups the last run held for approval, in words for the Overview, or undefined when it held none. */
export function heldText(file: DataFile): string | undefined {
  const held = file.heldGroups ?? [];
  if (held.length === 0) return undefined;
  return `Held for the owner's approval: ${listed(held)}. ${held.length === 1 ? "Its" : "Each one's"} only active repo is private, so ${held.length === 1 ? "it has" : "they have"} no figures yet.`;
}
