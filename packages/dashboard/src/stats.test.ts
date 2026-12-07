import { describe, expect, test } from "bun:test";
import {
  activityFigures,
  commitStyleFigures,
  type DataFile,
  publish,
  pullRequestsFigures,
  readDataFile,
  rhythmFigures,
} from "@tallied/core";
import { collected, config, day, repo } from "../../core/src/publish/publish-test-data.ts";
import { readLoaded } from "./load.ts";
import { deck, freshness, hero } from "./stats.ts";

const PUB = "R_kgDOpublic";
const PRIV = "R_kgDOnorow1";
const REPOS = [repo(PUB, "octo-cat/site", false, ["Studio"]), repo(PRIV, "octo-cat/secret", true, ["Studio"])];
const DAYS = [
  day("2026-11-24", PUB, 3),
  day("2026-11-25", PUB, 2),
  day("2026-11-25", PRIV, 4),
  day("2026-11-30", PRIV, 1),
];

/** A data file as a run publishes it, read back through core's reader, as the dashboard reads it. */
function file(): DataFile {
  const parsed = readDataFile(JSON.stringify(publish(collected(REPOS, DAYS), config())));
  if (!parsed.ok) throw new Error("the test data file doesn't read");
  return parsed.value;
}

describe("hero", () => {
  test("the year's commits and its four figures come from core's own card figures", () => {
    const f = file();
    const top = hero(f);
    expect(top.commits).toBe(String(commitStyleFigures(f).commits));
    expect(top.facts).toEqual([
      { label: "PRs merged", value: String(pullRequestsFigures(f).merged) },
      { label: "Reviews given", value: String(pullRequestsFigures(f).reviews) },
      {
        label: "Current streak",
        value: `${activityFigures(f).streak} ${activityFigures(f).streak === 1 ? "day" : "days"}`,
      },
      { label: "Active days", value: String(activityFigures(f).activeDays) },
    ]);
  });

  test("the repos are worded as the cards word them, the private ones never named", () => {
    expect(hero(file()).repos).not.toContain("secret");
  });
});

describe("deck", () => {
  test("a tab per card, in order; the Split card's only once it's published", () => {
    const names = (split: boolean) => deck(file(), split).map((t) => t.card);
    expect(names(false)).toEqual(["activity", "rhythm", "languages", "pull-requests", "commit-style", "projects"]);
    expect(names(true)).toEqual([...names(false), "split"]);
  });

  test("each fact is the card's own figure, in the card's words", () => {
    const f = file();
    const tab = (card: string) => deck(f, true).find((t) => t.card === card);
    expect(tab("rhythm")?.facts[0]).toEqual({ label: "Busiest hour", value: "9 am" });
    expect(rhythmFigures(f).busiestHour).toBe(9);
    expect(tab("pull-requests")?.facts[1]).toEqual({ label: "Median time to merge", value: "< 1 h" });
    expect(tab("languages")?.facts).toEqual([]);
    expect(tab("split")?.facts.map((x) => x.label)).toEqual(["Public commits", "Private commits", "Private repos"]);
  });

  test("no tab names a private repo", () => {
    expect(JSON.stringify(deck(file(), true))).not.toContain("secret");
  });
});

describe("freshness", () => {
  const at = "2026-12-01T06:00:00Z";
  test("says how old the data is, and calls two days or more stale", () => {
    expect(freshness(at, new Date("2026-12-01T06:30:00Z"))).toEqual({
      text: "Updated less than an hour ago",
      stale: false,
    });
    expect(freshness(at, new Date("2026-12-01T12:00:00Z"))).toEqual({ text: "Updated 6 hours ago", stale: false });
    expect(freshness(at, new Date("2026-12-03T05:59:00Z"))).toEqual({ text: "Updated 1 day ago", stale: false });
    expect(freshness(at, new Date("2026-12-03T06:00:00Z"))).toEqual({ text: "Updated 2 days ago", stale: true });
  });

  test("an unreadable date is stale and says so", () => {
    expect(freshness("not a date", new Date(at))).toEqual({ text: "Data date unknown", stale: true });
  });
});

describe("readLoaded", () => {
  test("a published data file reads; anything else is a problem that names no value", () => {
    expect(readLoaded(JSON.stringify(file())).ok).toBe(true);
    const bad = readLoaded('{"schemaVersion": "9.9.9", "secret": "acme/client-app"}');
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(bad)).not.toContain("acme");
  });
});
