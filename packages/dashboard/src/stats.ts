// What the Overview shows, worked out from the deployed data file with core's own figures, so every number matches the
// card it sits beside: each fact is one of the card's own labelled figures (render-cards' shared/figures.ts), so its
// label and wording are the card's. None of these figures
// needs tallied.yml, which isn't published: the hero and the deck use only what the data file holds. The Languages tab
// shows its card alone, since its figures depend on tallied.yml's language settings.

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
} from "@tallied/core";
import {
  activityFigureList,
  commitStyleFigureList,
  projectsFigureList,
  pullRequestsFigureList,
  rhythmFigureList,
  splitFigureList,
} from "@tallied/render-cards/figures";
import { count, plural, reposText } from "@tallied/render-cards/words";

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

/** The figures labelled `labels` in a card's list, in that order: the card's own label and value for each. */
function pick(list: readonly Fact[], labels: readonly string[]): Fact[] {
  return labels.map((label) => {
    const fact = list.find((f) => f.label === label);
    if (fact === undefined) throw new Error(`The card has no figure labelled ${label}.`);
    return fact;
  });
}

export function hero(file: DataFile): Hero {
  const prs = pullRequestsFigureList(pullRequestsFigures(file));
  const activity = activityFigureList(activityFigures(file));
  return {
    commits: count(commitStyleFigures(file).commits),
    repos: reposText(allProjects(file).repos),
    facts: [
      ...pick(prs, ["Pull requests merged", "Reviews given"]),
      ...pick(activity, ["Current streak", "Active days"]),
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
      name: "Activity",
      facts: pick(activityFigureList(activityFigures(file)), ["Current streak", "Longest streak", "Active days"]),
    },
    {
      card: "rhythm",
      name: "Rhythm",
      facts: pick(rhythmFigureList(rhythmFigures(file)), ["Busiest hour", "Busiest day", "Sessions"]),
    },
    { card: "languages", name: "Languages", facts: [] },
    {
      card: "pull-requests",
      name: "Pull requests",
      facts: pick(pullRequestsFigureList(pullRequestsFigures(file)), [
        "Pull requests merged",
        "Pull requests opened",
        "Median time to merge",
      ]),
    },
    {
      card: "commit-style",
      name: "Commit style",
      facts: pick(commitStyleFigureList(commitStyleFigures(file)), [
        "Conventional messages",
        "Typical commit, lines",
        "Small commits",
      ]),
    },
    {
      card: "projects",
      name: "Projects",
      facts: pick(projectsFigureList(allProjects(file)), ["Repos with activity", "Stars", "Releases"]),
    },
  ];
  if (split) tabs.push({ card: "split", name: "Public and private", facts: splitFigureList(splitFigures(file)) });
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
