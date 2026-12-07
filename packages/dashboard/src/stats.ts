// What the Overview shows, worked out from the deployed data file with core's own figures, so every number matches the
// card it sits beside, and worded with the cards' own words (render-cards' shared/words.ts). None of these figures
// needs tallied.yml, which isn't published: the hero and the deck use only what the data file holds. The Languages tab
// shows its card alone, since its figures depend on tallied.yml's language settings.

import {
  activityFigures,
  commitStyleFigures,
  type DataFile,
  projectsFigures,
  pullRequestsFigures,
  rhythmFigures,
  splitFigures,
} from "@tallied/core";
import { below, clockHour, compact, count, percent, plural, reposText, upTo } from "@tallied/render-cards/words";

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
  readonly card: "activity" | "rhythm" | "languages" | "pull-requests" | "commit-style" | "projects" | "split";
  readonly name: string;
  readonly facts: readonly Fact[];
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const days = (n: number) => plural(n, "day", "days");

export function hero(file: DataFile): Hero {
  const style = commitStyleFigures(file);
  const prs = pullRequestsFigures(file);
  const activity = activityFigures(file);
  const projects = projectsFigures(file);
  return {
    commits: count(style.commits),
    repos: projects.scope === undefined ? reposText(projects.repos) : "",
    facts: [
      { label: "PRs merged", value: count(prs.merged) },
      { label: "Reviews given", value: count(prs.reviews) },
      { label: "Current streak", value: days(activity.streak) },
      { label: "Active days", value: count(activity.activeDays) },
    ],
  };
}

/** The deck's card tabs, in the Overview's order. The Split card's tab shows only where `split` is true. */
export function deck(file: DataFile, split: boolean): DeckTab[] {
  const activity = activityFigures(file);
  const rhythm = rhythmFigures(file);
  const prs = pullRequestsFigures(file);
  const style = commitStyleFigures(file);
  const projects = projectsFigures(file);
  const tabs: DeckTab[] = [
    {
      card: "activity",
      name: "Activity",
      facts: [
        { label: "Current streak", value: days(activity.streak) },
        { label: "Longest streak", value: days(activity.longest) },
        { label: "Active days", value: count(activity.activeDays) },
      ],
    },
    {
      card: "rhythm",
      name: "Rhythm",
      facts: [
        { label: "Busiest hour", value: rhythm.busiestHour === undefined ? "—" : clockHour(rhythm.busiestHour) },
        {
          label: "Busiest day",
          value: rhythm.busiestWeekday === undefined ? "—" : (WEEKDAYS[rhythm.busiestWeekday] ?? "—"),
        },
        { label: "Sessions", value: count(rhythm.sessions) },
      ],
    },
    { card: "languages", name: "Languages", facts: [] },
    {
      card: "pull-requests",
      name: "Pull requests",
      facts: [
        { label: "Merged", value: `${count(prs.merged)} of ${count(prs.opened)}` },
        { label: "Median time to merge", value: upTo(prs.mergeTime) },
        { label: "Reviews given", value: count(prs.reviews) },
      ],
    },
    {
      card: "commit-style",
      name: "Commit style",
      facts: [
        { label: "Conventional Commits", value: style.commits === 0 ? "—" : percent(style.conventionalShare) },
        { label: "Typical commit, lines", value: below(style.typicalSize) },
        {
          label: `Under ${count(style.smallLines)} lines`,
          value: style.smallShare === undefined ? "—" : percent(style.smallShare),
        },
      ],
    },
    {
      card: "projects",
      name: "Projects",
      facts:
        projects.scope === undefined
          ? [
              { label: "Stars", value: compact(projects.stars) },
              { label: "Releases", value: count(projects.releases) },
              { label: "Busy repos", value: `${count(projects.active)} of ${count(projects.reposActive)}` },
            ]
          : [],
    },
  ];
  if (split) {
    const sides = splitFigures(file);
    tabs.push({
      card: "split",
      name: "Public and private",
      facts: [
        { label: "Public commits", value: count(sides.public.commits) },
        { label: "Private commits", value: count(sides.private.commits) },
        { label: "Private repos", value: "Counted, never named" },
      ],
    });
  }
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
        : `Updated ${days(daysOld)} ago`;
  // The run is daily; two days without one means at least one was missed.
  return { text, stale: hours >= 48 };
}
