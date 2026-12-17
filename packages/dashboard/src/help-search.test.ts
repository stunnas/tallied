import { describe, expect, test } from "bun:test";
import { around, needCounts, pieces, search, shownSections, termOf } from "./help-search.ts";
import type { Setup } from "./help-setup.ts";
import { TOPICS } from "./help-topics.ts";

const NOBODY: Setup = {};
const live = (waiting: readonly string[] | undefined): Setup => ({
  live: { hour: 6, timezone: "UTC", refused: false, waiting },
});
const topic = (id: string) => {
  const found = TOPICS.find((t) => t.id === id);
  if (found === undefined) throw new Error(id);
  return found;
};
const ids = (sections: readonly { readonly id: string }[]) => sections.map((s) => s.id);

describe("Help's search", () => {
  test("finds sections holding every word, in the contents' order, ignoring case and extra spaces", () => {
    const hits = search({ query: "  FRESHNESS   alarm ", need: "all", mine: false }, NOBODY);
    expect(hits.map((h) => `${h.topic.id}/${h.section.id}`)).toEqual([
      "schedule/hour",
      "schedule/paused",
      "trouble/alarm",
    ]);
    expect(hits[2]?.snippet).toContain("freshness alarm");
  });

  test("finds nothing for a blank box, or words no section has together", () => {
    expect(search({ query: "   ", need: "all", mine: false }, NOBODY)).toEqual([]);
    expect(search({ query: "freshness bubblegum", need: "all", mine: false }, NOBODY)).toEqual([]);
  });

  test("searches the topic's title too, so a topic's name finds its sections", () => {
    const hits = search({ query: "privacy leak", need: "all", mine: false }, NOBODY);
    expect(hits.map((h) => h.section.id)).toEqual(["leak"]);
  });

  test("keeps to the I want to choice", () => {
    const hits = search({ query: "hour", need: "change", mine: false }, NOBODY);
    expect(hits.every((h) => h.section.need === "change")).toBe(true);
    expect(hits.map((h) => h.section.id)).toContain("hour");
  });

  test("cuts a long line around the word, marking the cuts", () => {
    const line = `${"a".repeat(100)} needle ${"b".repeat(100)}`;
    const cut = around(line, "needle", 40);
    expect(cut.startsWith("…")).toBe(true);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut).toContain("needle");
    expect(around("short", "x", 40)).toBe("short");
    // A long line without the word is cut from its start.
    expect(around(`${"a".repeat(100)}`, "needle", 40).startsWith("a")).toBe(true);
  });

  test("splits text at the search's words for highlighting, ignoring case", () => {
    expect(pieces("Run the Workflow by hand", "workflow hand")).toEqual([
      { text: "Run the ", hit: false },
      { text: "Workflow", hit: true },
      { text: " by ", hit: false },
      { text: "hand", hit: true },
    ]);
    expect(pieces("nothing", "")).toEqual([{ text: "nothing", hit: false }]);
    expect(termOf("  Two   Words ")).toBe("two words");
    // Overlapping words: the longer match wins.
    expect(
      pieces("the workflow", "work workflow")
        .filter((p) => p.hit)
        .map((p) => p.text),
    ).toEqual(["workflow"]);
  });
});

describe("Only my setup", () => {
  test("hides A change is waiting once the owner's tallied.yml shows nothing waits", () => {
    const filter = { query: "", need: "all", mine: true } as const;
    expect(ids(shownSections(topic("trouble"), filter, live([])))).not.toContain("waiting");
    expect(ids(shownSections(topic("trouble"), filter, live(["a new source, s2"])))).toContain("waiting");
  });

  test("keeps it while that's unknown: nobody signed in, or what's waiting can't be told", () => {
    const filter = { query: "", need: "all", mine: true } as const;
    expect(ids(shownSections(topic("trouble"), filter, NOBODY))).toContain("waiting");
    expect(ids(shownSections(topic("trouble"), filter, live(undefined)))).toContain("waiting");
  });

  test("off, shows everything", () => {
    expect(ids(shownSections(topic("trouble"), { query: "", need: "all", mine: false }, live([])))).toContain(
      "waiting",
    );
  });

  test("counts each I want to choice under it", () => {
    const all = needCounts(false, live([]));
    const mine = needCounts(true, live([]));
    expect(all.all).toBe(TOPICS.reduce((n, t) => n + t.sections.length, 0));
    expect(all.fix + all.change + all.understand).toBe(all.all);
    expect(mine.fix).toBe(all.fix - 1);
    expect(mine.all).toBe(all.all - 1);
  });
});
