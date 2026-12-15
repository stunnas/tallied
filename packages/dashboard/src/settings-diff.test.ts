import { describe, expect, test } from "bun:test";
import { type DiffLine, diffParts, lcsSteps, lineDiff } from "./settings-diff.ts";

/** A line's number in its own file: the draft's for an added line, the file as opened's otherwise. */
const number = (line: DiffLine) => (line.kind === "added" ? line.after : line.before);
const kinds = (before: string, after: string) => lineDiff(before, after).map((line) => `${line.kind[0]} ${line.text}`);

describe("tallied.yml's diff", () => {
  test("keeps unchanged lines and shows a changed line as removed then added", () => {
    expect(kinds("a\nb\nc\n", "a\nB\nc\n")).toEqual(["s a", "r b", "a B", "s c"]);
  });

  test("shows lines added and removed, with their numbers in their own file", () => {
    const lines = lineDiff("a\nb\n", "a\nx\nb\ny\n");
    expect(lines.map((line) => [line.kind, line.text, number(line)])).toEqual([
      ["same", "a", 1],
      ["added", "x", 2],
      ["same", "b", 2],
      ["added", "y", 4],
    ]);
    expect(kinds("a\nb\nc\n", "a\nc\n")).toEqual(["s a", "r b", "s c"]);
  });

  test("treats CRLF and a missing last newline as the same lines", () => {
    expect(kinds("a\r\nb\r\n", "a\nb")).toEqual(["s a", "s b"]);
  });

  test("folds unchanged lines away from changes, keeping two around each", () => {
    const before = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].join("\n");
    const after = before.replace("5", "five");
    const parts = diffParts(lineDiff(before, after));
    expect(
      parts.map((part) => ("folded" in part ? `fold ${part.folded}` : part.lines.map((l) => l.text).join(","))),
    ).toEqual(["fold 2", "3,4,5,five,6,7", "fold 3"]);
  });

  test("sets aside the lines both share at the start and end, so a one-line edit to a long file stays one line", () => {
    const long = Array.from({ length: 5000 }, (_, i) => `key${i}: ${i}`).join("\n");
    const lines = lineDiff(long, long.replace("key2500: 2500", "key2500: changed"));
    expect(lines.filter((line) => line.kind !== "same").map((line) => [line.kind, line.text, number(line)])).toEqual([
      ["removed", "key2500: 2500", 2501],
      ["added", "key2500: changed", 2501],
    ]);
    expect(lines).toHaveLength(5001);
  });

  test("handles no change, changes at the first and last line, an empty side, and two changes apart", () => {
    expect(diffParts(lineDiff("a\nb\n", "a\nb\n"))).toEqual([{ folded: 2 }]);
    expect(kinds("a\nb\nc\n", "A\nb\nC\n")).toEqual(["r a", "a A", "s b", "r c", "a C"]);
    expect(kinds("", "a\n")).toEqual(["r ", "a a"]);
    // Repeated lines, where the shared start and end could overlap.
    expect(kinds("a\na\n", "a\na\na\n")).toEqual(["s a", "s a", "a a"]);
    expect(kinds("a\na\na\n", "a\n")).toEqual(["s a", "r a", "r a"]);
    const apart = ["x", "1", "2", "3", "4", "5", "6", "y"].join("\n");
    const parts = diffParts(lineDiff(apart, apart.replace("x", "X").replace("y", "Y")));
    expect(parts.map((part) => ("folded" in part ? `fold ${part.folded}` : part.lines.length))).toEqual([
      4,
      "fold 2",
      4,
    ]);
  });

  test("shows a very large changed middle as replaced whole, rather than working out every pair of lines", () => {
    const big = (mark: string) => Array.from({ length: 2500 }, (_, i) => `${mark}${i}`).join("\n");
    const lines = lineDiff(big("a"), big("b"));
    expect(lines.filter((line) => line.kind === "removed")).toHaveLength(2500);
    expect(lines.filter((line) => line.kind === "added")).toHaveLength(2500);
  });
});

describe("line numbers on both sides", () => {
  test("kept lines carry both numbers, which differ after an added line", () => {
    const lines = lineDiff("a\nb\nc", "a\nnew\nb\nc");
    expect(
      lines.map((l) => [l.kind, "before" in l ? l.before : undefined, "after" in l ? l.after : undefined]),
    ).toEqual([
      ["same", 1, 1],
      ["added", undefined, 2],
      ["same", 2, 3],
      ["same", 3, 4],
    ]);
  });

  test("a removed line has only its number as opened", () => {
    const lines = lineDiff("a\nold\nb", "a\nb");
    expect(lines.find((l) => l.kind === "removed")).toEqual({ kind: "removed", text: "old", before: 2 });
    expect(lines.at(-1)).toMatchObject({ kind: "same", before: 3, after: 2 });
  });
});

describe("diffParts for the whole file", () => {
  test("with no limit on context, nothing is folded", () => {
    const text = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
    const lines = lineDiff(text, text.replace("line 10", "line ten"));
    expect(diffParts(lines).some((part) => "folded" in part)).toBe(true);
    const whole = diffParts(lines, Number.POSITIVE_INFINITY);
    expect(whole).toHaveLength(1);
    expect("lines" in (whole[0] ?? {}) && (whole[0] as { lines: unknown[] }).lines).toHaveLength(21);
  });
});

describe("past the size limit", () => {
  test("a middle too big to compare shows as replaced, each line still with its number in its own file", () => {
    const before = Array.from({ length: 2100 }, (_, i) => `a${i}`).join("\n");
    const after = Array.from({ length: 2100 }, (_, i) => `b${i}`).join("\n");
    const lines = lineDiff(before, after);
    expect(lines.slice(0, 2)).toEqual([
      { kind: "removed", text: "a0", before: 1 },
      { kind: "removed", text: "a1", before: 2 },
    ]);
    expect(lines[2100]).toEqual({ kind: "added", text: "b0", after: 1 });
    expect(lines.at(-1)).toEqual({ kind: "added", text: "b2099", after: 2100 });
  });
});

describe("lcsSteps", () => {
  test("keeps the most in common, a removed item before an added one on a tie", () => {
    expect(lcsSteps(["a", "b", "c"], ["a", "x", "c"])).toEqual(["same", "removed", "added", "same"]);
    expect(lcsSteps([], ["x"])).toEqual(["added"]);
    expect(lcsSteps(["x"], [])).toEqual(["removed"]);
  });
});
