// The Languages, Activity, Rhythm, Pull requests, Commit style and Projects cards end to end: core works out their figures from a data file and render-cards draws
// them, so the two must agree on the figures' shape.

import { describe, expect, test } from "bun:test";
import {
  type ActivityFigures,
  activityFigures,
  type CommitStyleFigures,
  commitStyleFigures,
  type DataFile,
  type LanguagesFigures,
  languagesFigures,
  type ProjectsFigures,
  type PullRequestsFigures,
  projectsFigures,
  pullRequestsFigures,
  type RhythmFigures,
  rhythmFigures,
  SCHEMA_VERSION,
  type SplitFigures,
  splitFigures,
} from "@tallied/core";
import {
  activityCard,
  commitStyleCard,
  type ActivityFigures as DrawnActivity,
  type CommitStyleFigures as DrawnCommitStyle,
  type LanguagesFigures as DrawnLanguages,
  type ProjectsFigures as DrawnProjects,
  type PullRequestsFigures as DrawnPullRequests,
  type RhythmFigures as DrawnRhythm,
  type SplitFigures as DrawnSplit,
  languagesCard,
  projectsCard,
  pullRequestsCard,
  renderCard,
  rhythmCard,
  splitCard,
} from "@tallied/render-cards";

// core and render-cards each declare the figures; each must be the other.
const sameFigures: [
  LanguagesFigures extends DrawnLanguages ? true : false,
  DrawnLanguages extends LanguagesFigures ? true : false,
  ActivityFigures extends DrawnActivity ? true : false,
  DrawnActivity extends ActivityFigures ? true : false,
  RhythmFigures extends DrawnRhythm ? true : false,
  DrawnRhythm extends RhythmFigures ? true : false,
  PullRequestsFigures extends DrawnPullRequests ? true : false,
  DrawnPullRequests extends PullRequestsFigures ? true : false,
  CommitStyleFigures extends DrawnCommitStyle ? true : false,
  DrawnCommitStyle extends CommitStyleFigures ? true : false,
  ProjectsFigures extends DrawnProjects ? true : false,
  DrawnProjects extends ProjectsFigures ? true : false,
  SplitFigures extends DrawnSplit ? true : false,
  DrawnSplit extends SplitFigures ? true : false,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true, true];
void sameFigures;

const FONTS = new URL("../../render-cards/fonts/", import.meta.url);

const FILE: DataFile = {
  schemaVersion: SCHEMA_VERSION,
  generatedAt: "2026-12-04T12:00:00Z",
  timezone: "UTC",
  timezoneSet: false,
  settings: {
    sources: [],
    groups: [],
    anonymousRows: [],
    privateGroups: [],
    retiredNumbers: [],
    namedRepos: [],
    namedOwners: [],
    showCount: false,
    firstReviewTimes: false,
    splitCard: false,
    contributionsElsewhere: false,
  },
  repos: [],
  days: [],
  repoDays: [],
};

describe("the cards from a data file", () => {
  test("core's figures for an empty year draw as cards that pass the card check", async () => {
    const languages = await renderCard(
      languagesCard(languagesFigures(FILE, { languages: { top: 5, minShare: 0.01, hide: [] } }), {
        layout: "signal",
        preset: "signal",
        mode: "auto",
        width: "narrow",
      }),
      FONTS,
    );
    expect(languages.alt).toContain("by lines changed: none yet.");
    const activity = await renderCard(
      activityCard(activityFigures(FILE), { layout: "ledger", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    expect(activity.alt).toContain("in 0 of 53 weeks");
    expect(activity.alt).toContain("Days count in UTC (no time zone set).");
    const rhythm = await renderCard(
      rhythmCard(rhythmFigures(FILE), { layout: "instrument", preset: "signal", mode: "auto", width: "narrow" }),
      FONTS,
    );
    expect(rhythm.alt).toContain("Rhythm, past year: no commits;");
    const prs = await renderCard(
      pullRequestsCard(pullRequestsFigures(FILE), { layout: "signal", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    expect(prs.alt).toContain("0 merged of 0 opened");
    const style = await renderCard(
      commitStyleCard(commitStyleFigures(FILE), { layout: "ledger", preset: "signal", mode: "auto", width: "narrow" }),
      FONTS,
    );
    expect(style.alt).toContain("Commit style, past year: no commits in the past year");
    const projects = await renderCard(
      projectsCard(projectsFigures(FILE), { layout: "instrument", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    expect(projects.alt).toContain("No public repos to list.");
    const split = await renderCard(
      splitCard(splitFigures(FILE), { layout: "ledger", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    expect(split.alt).toContain("Public and private, past year: no commits in the past year.");
  });
});
