import { describe, expect, test } from "bun:test";
import type { DiffLine } from "./settings-diff.ts";
import { lineDiff } from "./settings-diff.ts";
import { splitRows, unifiedRows, wordDiff } from "./settings-diff-rows.ts";

const markedIn = (segments: readonly { text: string; changed: boolean }[]) =>
  segments.filter((s) => s.changed).map((s) => s.text);

describe("wordDiff", () => {
  test("marks only the words that changed", () => {
    expect(wordDiff("timezone: America/Chicago", "timezone: America/New_York")).toEqual({
      before: [
        { text: "timezone: America/", changed: false },
        { text: "Chicago", changed: true },
      ],
      after: [
        { text: "timezone: America/", changed: false },
        { text: "New_York", changed: true },
      ],
    });
    expect(wordDiff("  hour: 6", "  hour: 22").after).toEqual([
      { text: "  hour: ", changed: false },
      { text: "22", changed: true },
    ]);
  });

  test("lines with only spaces in common, or too long to compare, show whole", () => {
    expect(wordDiff("a b", "c d")).toEqual({
      before: [{ text: "a b", changed: false }],
      after: [{ text: "c d", changed: false }],
    });
    const long = Array.from({ length: 500 }, (_, i) => `w${i}`).join(" ");
    expect(wordDiff(long, `${long} x`).after).toEqual([{ text: `${long} x`, changed: false }]);
  });
});

describe("rows", () => {
  const lines = lineDiff("keep\ncoAuthoredLines: split\nend", "keep\ncoAuthoredLines: full\nend\nadded");

  test("one column: each change's removed line before its added one, the pair marked word by word", () => {
    const rows = unifiedRows(lines);
    expect(rows.map((r) => [r.kind, r.before, r.after])).toEqual([
      ["same", 1, 1],
      ["removed", 2, undefined],
      ["added", undefined, 2],
      ["same", 3, 3],
      ["added", undefined, 4],
    ]);
    expect(rows[1]?.segments.filter((s) => s.changed).map((s) => s.text)).toEqual(["split"]);
    expect(rows[2]?.segments.filter((s) => s.changed).map((s) => s.text)).toEqual(["full"]);
    // An added line with no removed line in its place shows whole.
    expect(rows[4]?.segments).toEqual([{ text: "added", changed: false }]);
  });

  test("side by side: a change pairs across, an added line has nothing on the left", () => {
    const rows = splitRows(lines);
    expect(rows.map((r) => [r.before?.kind, r.before?.number, r.after?.kind, r.after?.number])).toEqual([
      ["same", 1, "same", 1],
      ["removed", 2, "added", 2],
      ["same", 3, "same", 3],
      [undefined, undefined, "added", 4],
    ]);
  });

  test("more removed than added lines: the extra ones have nothing on the right", () => {
    const rows = splitRows(lineDiff("a\nx\ny\nb", "a\nz\nb"));
    expect(rows.map((r) => [r.before?.kind, r.after?.kind])).toEqual([
      ["same", "same"],
      ["removed", "added"],
      ["removed", undefined],
      ["same", "same"],
    ]);
  });
});

describe("rows: edge cases", () => {
  test("one column, more removed than added lines: the extra one shows whole, unmarked", () => {
    const rows = unifiedRows(lineDiff("a\nx: 1\ny: 2\nb", "a\nx: 3\nb"));
    expect(rows.map((r) => [r.kind, r.before, r.after])).toEqual([
      ["same", 1, 1],
      ["removed", 2, undefined],
      ["removed", 3, undefined],
      ["added", undefined, 2],
      ["same", 4, 3],
    ]);
    expect(markedIn(rows[1]?.segments ?? [])).toEqual(["1"]);
    expect(rows[2]?.segments).toEqual([{ text: "y: 2", changed: false }]);
    expect(markedIn(rows[3]?.segments ?? [])).toEqual(["3"]);
  });

  test("removed lines straight after added ones start a new change, so each change reads old then new", () => {
    const lines: DiffLine[] = [
      { kind: "added", text: "new: 1", after: 1 },
      { kind: "removed", text: "old: 1", before: 1 },
    ];
    expect(unifiedRows(lines).map((r) => r.kind)).toEqual(["added", "removed"]);
    // Two changes, neither with a partner: nothing is compared word by word.
    expect(splitRows(lines).map((r) => [r.before?.kind, r.after?.kind])).toEqual([
      [undefined, "added"],
      ["removed", undefined],
    ]);
    expect(unifiedRows(lines).every((r) => r.segments.every((s) => !s.changed))).toBe(true);
  });

  test("an empty line on either side shows whole, unmarked", () => {
    expect(wordDiff("", "x: 1")).toEqual({
      before: [{ text: "", changed: false }],
      after: [{ text: "x: 1", changed: false }],
    });
  });

  test("words in any script are compared whole", () => {
    // Compared by ASCII letters, "Ü" would be a word of its own, and only "ben" would be marked.
    expect(markedIn(wordDiff("label: Über", "label: Üben").after)).toEqual(["Üben"]);
  });
});
