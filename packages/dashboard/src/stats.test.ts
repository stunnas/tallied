import { describe, expect, test } from "bun:test";
import { type CollectedDay, type DataFile, publish, readDataFile, TROPHY_IDS, trophies } from "@tallied/core";
// Core's own fixture for publish(): a small set of repos and days whose figures are easy to work out by hand.
import { collected, config, day, ID, smallYear } from "@tallied/core/test-data";
import { deck, freshness, hero, levelLabel, trophyEntries, trophyLevel } from "./stats.ts";

const { repos: REPOS, days: DAYS } = smallYear();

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
    expect(hero(file([day("2026-11-30", ID.pub, 1200)])).commits).toBe("1,200");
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

describe("trophyEntries", () => {
  test("every trophy, earned or not, in core's order, each labelled as the line under its tile says", () => {
    const f = file();
    const entries = trophyEntries(f);
    const core = trophies(f);
    expect(entries.map((e) => e.id)).toEqual([...TROPHY_IDS]);
    for (const [i, entry] of entries.entries()) {
      const trophy = core[i];
      if (trophy === undefined) throw new Error("core has fewer trophies");
      expect(entry.earned).toBe(trophy.level > 0);
      expect(entry.label).toBe(
        trophy.withheld.length > 0 ? "Needs a setting" : levelLabel(trophy.level, trophy.maxLevel),
      );
    }
    expect(entries.find((e) => e.id === "night-owl")?.card).toBe("rhythm");
  });

  test("a trophy a setting holds back says so, rather than 'Not yet'", () => {
    // The small year sets no time zone, so trophies read by hour or by day are withheld.
    const entries = trophyEntries(file());
    expect(entries.find((e) => e.id === "night-owl")).toMatchObject({ earned: false, label: "Needs a setting" });
    expect(entries.find((e) => e.id === "first-merge")).toMatchObject({ earned: true, label: "Earned" });
    expect(entries.find((e) => e.id === "polyglot")).toMatchObject({ earned: false, label: "Not yet" });
    expect(entries.find((e) => e.id === "merge-train")?.label).toMatch(/^Level [1-5] of 5$/);
  });

  test("each tile's alt says what the trophy is and how it's earned, as the tile does, then its label", () => {
    const first = trophyEntries(file()).find((e) => e.id === "first-merge");
    expect(first?.alt).toStartWith("First Merge, a trophy on the Pull requests card: ");
    expect(first?.alt).toEndWith("; one level. Earned.");
  });
});

describe("trophyLevel", () => {
  test("a trophy a setting withholds needs that setting, whatever its level; the rest say their level", () => {
    expect(trophyLevel({ level: 0, maxLevel: 5, withheld: ["timezone"] })).toBe("Needs a setting");
    expect(trophyLevel({ level: 3, maxLevel: 5, withheld: [] })).toBe("Level 3 of 5");
    expect(trophyLevel({ level: 0, maxLevel: 1, withheld: [] })).toBe("Not yet");
  });
});

describe("levelLabel", () => {
  test("says a level of five, earned for one level, and not yet for none", () => {
    expect(levelLabel(4, 5)).toBe("Level 4 of 5");
    expect(levelLabel(1, 1)).toBe("Earned");
    expect(levelLabel(0, 5)).toBe("Not yet");
    expect(levelLabel(0, 1)).toBe("Not yet");
  });
});
