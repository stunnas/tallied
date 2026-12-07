// Each card's figures as labelled values, every one its layouts can show, in the order Instrument's grid and Ledger's
// rows show them; Signal and the narrow sizes show some of each list, picked by label or as a slice. The dashboard shows some of them beside each
// card, so a figure reads the same in both. Only words and type imports: the dashboard's browser bundle uses this
// module without the renderer.

import type { ActivityFigures } from "../activity.tsx";
import type { CommitStyleFigures, CommitTypeName } from "../commit-style.tsx";
import type { ProjectsFigures, RepoState } from "../projects.tsx";
import type { PullRequestsFigures } from "../pull-requests.tsx";
import type { RhythmFigures } from "../rhythm.tsx";
import type { SplitFigures } from "../split.tsx";
import type { LabelledFigure } from "./layouts.tsx";
import { below, clockHour, compact, count, duration, percent, plural, shares, upTo, WEEKDAYS } from "./words.ts";

export const days = (n: number) => plural(n, "day", "days");

/** The figures labelled `labels` in a card's list, in that order. A label the list doesn't have is a bug: it throws. */
export function pickFigures(list: readonly LabelledFigure[], labels: readonly string[]): LabelledFigure[] {
  return labels.map((label) => {
    const figure = list.find((f) => f.label === label);
    if (figure === undefined) throw new Error(`No figure labelled ${label}.`);
    return figure;
  });
}

/** Weeks with at least one active day. */
export const activeWeeks = (figures: ActivityFigures) => figures.weeks.filter((week) => week.activeDays > 0).length;

/** Current streak, longest streak, active days, weeks active. */
export function activityFigureList(figures: ActivityFigures): LabelledFigure[] {
  return [
    { label: "Current streak", value: days(figures.streak) },
    { label: "Longest streak", value: days(figures.longest) },
    { label: "Active days", value: String(figures.activeDays) },
    { label: "Weeks active", value: `${activeWeeks(figures)} of ${figures.weeks.length}` },
  ];
}

/** Busiest hour, busiest day, sessions, average session. */
export function rhythmFigureList(figures: RhythmFigures): LabelledFigure[] {
  const day = figures.busiestWeekday === undefined ? undefined : WEEKDAYS[figures.busiestWeekday];
  return [
    { label: "Busiest hour", value: figures.busiestHour === undefined ? "—" : clockHour(figures.busiestHour) },
    { label: "Busiest day", value: day ?? "—" },
    { label: "Sessions", value: count(figures.sessions) },
    { label: "Average session", value: duration(figures.averageMinutes) },
  ];
}

export const perReview = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The fourth figure's label: the first-review wait where published, else the user's own review response. */
export const waitLabel = (figures: PullRequestsFigures) =>
  figures.waitTime.kind === "firstReview" ? "Median first review" : "Median review response";

/** Merged, opened, then the four the narrow card shows: time to merge, reviews, comments per review, the wait. */
export function pullRequestsFigureList(figures: PullRequestsFigures): LabelledFigure[] {
  return [
    { label: "Pull requests merged", value: count(figures.merged) },
    { label: "Pull requests opened", value: count(figures.opened) },
    { label: "Median time to merge", value: upTo(figures.mergeTime) },
    { label: "Reviews given", value: count(figures.reviews) },
    { label: "Comments per review", value: perReview(figures.commentsPerReview) },
    { label: waitLabel(figures), value: upTo(figures.waitTime.range) },
  ];
}

/** A type as the legend writes it: "Feat", and "CI" for ci. */
export const typeName = (type: CommitTypeName) =>
  type === "ci" ? "CI" : `${type[0]?.toUpperCase() ?? ""}${type.slice(1)}`;

/** Commits, typical size, then the three Signal shows (conventional, subject length, small), then the top type. */
export function commitStyleFigureList(figures: CommitStyleFigures): LabelledFigure[] {
  return [
    { label: "Commits", value: count(figures.commits) },
    { label: "Typical commit, lines", value: below(figures.typicalSize) },
    { label: "Conventional messages", value: figures.commits === 0 ? "—" : percent(figures.conventionalShare) },
    { label: "Median subject length", value: below(figures.subjectLength) },
    { label: "Small commits", value: figures.smallShare === undefined ? "—" : percent(figures.smallShare) },
    { label: "Top type", value: figures.types[0] === undefined ? "—" : typeName(figures.types[0].type) },
  ];
}

export const STATE_WORDS: Readonly<Record<RepoState, string>> = {
  active: "Active",
  quiet: "Quiet",
  none: "No activity",
};

/**
 * Over every repo: repos with activity and quiet, then stars, followers, releases, test share. For one repo: its
 * state, stars, releases, test share. For a group, whose repos aren't counted: releases and test share.
 */
export function projectsFigureList(figures: ProjectsFigures): LabelledFigure[] {
  const releases = { label: "Releases", value: count(figures.releases) };
  const tests = { label: "Test share", value: figures.testShare === undefined ? "—" : percent(figures.testShare) };
  if (figures.scope === undefined) {
    return [
      { label: "Repos with activity", value: count(figures.reposActive) },
      { label: "Quiet repos", value: count(figures.quiet) },
      { label: "Stars", value: compact(figures.stars) },
      { label: "Followers", value: figures.followers === undefined ? "—" : compact(figures.followers) },
      releases,
      tests,
    ];
  }
  if ("state" in figures) {
    return [
      { label: "State", value: STATE_WORDS[figures.state] },
      { label: "Stars", value: compact(figures.stars) },
      releases,
      tests,
    ];
  }
  return [releases, tests];
}

/** Public commits, private commits, the public share. */
export function splitFigureList(figures: SplitFigures): LabelledFigure[] {
  return [
    { label: "Public commits", value: count(figures.public.commits) },
    { label: "Private commits", value: count(figures.private.commits) },
    { label: "Public share", value: shares(figures.public.commits, figures.private.commits)[0] },
  ];
}
