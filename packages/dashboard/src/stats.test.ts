import { describe, expect, test } from "bun:test";
import { type CollectedDay, type DataFile, publish, readDataFile } from "@tallied/core";
// Core's own fixture for publish(): a small set of repos and days whose figures are easy to work out by hand.
import { collected, config, day, repo } from "../../core/src/publish/publish-test-data.ts";
import { deck, freshness, hero } from "./stats.ts";

const PUB = "R_kgDOpublic";
const PRIV = "R_kgDOnorow1";
const REPOS = [repo(PUB, "octo-cat/site", false, ["Studio"]), repo(PRIV, "octo-cat/secret", true, ["Studio"])];
// Ten commits on three days, 24 and 25 November in a row; five public, five private. 25 November 2026 is a Wednesday.
const DAYS = [
  day("2026-11-24", PUB, 3),
  day("2026-11-25", PUB, 2),
  day("2026-11-25", PRIV, 4),
  day("2026-11-30", PRIV, 1),
];

/** A data file as a run publishes it, read back through core's reader, as the dashboard reads it. */
function file(days: readonly CollectedDay[] = DAYS): DataFile {
  const parsed = readDataFile(JSON.stringify(publish(collected(REPOS, days), config())));
  if (!parsed.ok) throw new Error("the test data file doesn't read");
  return parsed.value;
}

const facts = (tabs: ReturnType<typeof deck>, card: string) =>
  Object.fromEntries((tabs.find((t) => t.card === card)?.facts ?? []).map((f) => [f.label, f.value]));

describe("hero", () => {
  test("the year's commits, the repos as the cards word them, and four figures", () => {
    expect(hero(file())).toEqual({
      commits: "10",
      repos: "1 public repo · private work counted, not named",
      facts: [
        { label: "Pull requests merged", value: "10" },
        { label: "Reviews given", value: "10" },
        { label: "Current streak", value: "1 day" },
        { label: "Active days", value: "3" },
      ],
    });
  });

  test("counts of 1,000 or more have a thousands separator", () => {
    expect(hero(file([day("2026-11-30", PUB, 1200)])).commits).toBe("1,200");
  });

  test("a year with nothing in it reads as zeros, not blanks", () => {
    expect(hero(file([])).facts.map((f) => f.value)).toEqual(["0", "0", "0 days", "0"]);
    expect(hero(file([])).commits).toBe("0");
  });
});

describe("deck", () => {
  test("a tab per card, in order; the Split card's only once it's published", () => {
    const names = (split: boolean) => deck(file(), split).map((t) => t.card);
    expect(names(false)).toEqual(["activity", "rhythm", "languages", "pull-requests", "commit-style", "projects"]);
    expect(names(true)).toEqual([...names(false), "split"]);
  });

  test("each fact is the card's own figure, under the card's own label", () => {
    const tabs = deck(file(), true);
    expect(facts(tabs, "activity")).toEqual({
      "Current streak": "1 day",
      "Longest streak": "2 days",
      "Active days": "3",
    });
    expect(facts(tabs, "rhythm")).toEqual({ "Busiest hour": "9 am", "Busiest day": "Wednesday", Sessions: "3" });
    expect(facts(tabs, "languages")).toEqual({});
    expect(facts(tabs, "pull-requests")).toEqual({
      "Pull requests merged": "10",
      "Pull requests opened": "10",
      "Median time to merge": "< 1 h",
    });
    expect(facts(tabs, "commit-style")).toEqual({
      "Conventional messages": "100%",
      "Typical commit, lines": "< 50",
      "Small commits": "100%",
    });
    expect(facts(tabs, "projects")).toEqual({ "Repos with activity": "1", Stars: "0", Releases: "0" });
    expect(facts(tabs, "split")).toEqual({ "Public commits": "5", "Private commits": "5", "Public share": "50%" });
  });

  test("with no activity, a figure that needs some is a dash, as on the cards", () => {
    const tabs = deck(file([]), true);
    expect(facts(tabs, "rhythm")).toEqual({ "Busiest hour": "—", "Busiest day": "—", Sessions: "0" });
    expect(facts(tabs, "pull-requests")["Median time to merge"]).toBe("—");
    expect(facts(tabs, "commit-style")).toEqual({
      "Conventional messages": "—",
      "Typical commit, lines": "—",
      "Small commits": "—",
    });
    expect(facts(tabs, "split")["Public share"]).toBe("—");
  });

  test("no tab names a private repo", () => {
    expect(JSON.stringify(deck(file(), true))).not.toContain("secret");
    expect(hero(file()).repos).not.toContain("secret");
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

  test("a date a little ahead of the visitor's clock is fresh, not negative", () => {
    expect(freshness(at, new Date("2026-12-01T05:50:00Z"))).toEqual({
      text: "Updated less than an hour ago",
      stale: false,
    });
  });

  test("an unreadable date is stale and says so", () => {
    expect(freshness("not a date", new Date(at))).toEqual({ text: "Data date unknown", stale: true });
  });
});
