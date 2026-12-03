import { describe, expect, test } from "bun:test";
import { COMMIT_SIZE_BINS, commitTypeOf, sessionsByDate, sizeBin } from "./commit-style.ts";

describe("commitTypeOf", () => {
  test.each([
    ["feat: add a card", "feat"],
    ["fix(core): round shares", "fix"],
    ["refactor!: drop the old reader", "refactor"],
    ["chore(deps)!: bump typebox", "chore"],
    ["Docs: say what a level shows", "docs"],
    ["revert: feat: add a card", "revert"],
    ["feat(): an empty scope", "feat"],
  ])("reads %j as %s", (subject, type) => {
    expect(commitTypeOf(subject)).toBe(type as ReturnType<typeof commitTypeOf>);
  });

  test.each([
    "Merge branch 'feature'",
    "Merge pull request #12 from octo-cat/fix",
    "feature: not a known type",
    "feat:no space after the colon",
    "feat: ",
    "feat(core: an unclosed scope",
    "feat((a)): a nested scope",
    "fixup! fix: round shares",
    "update the readme",
    "",
  ])("reads %j as none", (subject) => {
    expect(commitTypeOf(subject)).toBe("none");
  });
});

describe("sizeBin", () => {
  test.each([
    [1, 0],
    [9, 0],
    [10, 1],
    [49, 1],
    [50, 2],
    [199, 2],
    [200, 3],
    [999, 3],
    [1000, 4],
    [5000, 4],
    [5001, 5],
    [1_000_000, 5],
  ])("puts %i lines changed in bin %i", (lines, bin) => {
    expect(sizeBin(lines)).toBe(bin);
  });

  test("puts a commit with no counted lines in no bin", () => {
    expect(sizeBin(0)).toBeUndefined();
    expect(sizeBin(Number.NaN)).toBeUndefined();
  });

  test("has one bin per lower bound, in order", () => {
    expect([...COMMIT_SIZE_BINS]).toEqual([...COMMIT_SIZE_BINS].sort((a, b) => a - b));
    expect(COMMIT_SIZE_BINS.map((low) => sizeBin(low))).toEqual(COMMIT_SIZE_BINS.map((_, index) => index));
  });
});

describe("sessionsByDate", () => {
  const at = (iso: string) => ({ date: iso.slice(0, 10), at: Date.parse(iso) });

  test("joins commits up to two hours apart, and starts a new session after a longer gap", () => {
    const sessions = sessionsByDate([
      at("2026-03-02T09:00:00Z"),
      at("2026-03-02T11:00:00Z"), // exactly two hours: the same session
      at("2026-03-02T13:00:01Z"), // just over: a new one
      at("2026-03-02T13:30:00Z"),
    ]);
    expect(sessions).toEqual(new Map([["2026-03-02", { sessions: 2, minutes: 120 + 30 }]]));
  });

  test("gives a lone commit a session of 0 minutes", () => {
    expect(sessionsByDate([at("2026-03-02T09:00:00Z")])).toEqual(
      new Map([["2026-03-02", { sessions: 1, minutes: 0 }]]),
    );
  });

  test("puts a session that runs past midnight on the day it started, whatever order the times come in", () => {
    const sessions = sessionsByDate([at("2026-03-03T00:30:00Z"), at("2026-03-02T23:30:00Z")]);
    expect(sessions).toEqual(new Map([["2026-03-02", { sessions: 1, minutes: 60 }]]));
  });

  test("gives nothing for no commits", () => {
    expect(sessionsByDate([])).toEqual(new Map());
  });
});
