import { describe, expect, test } from "bun:test";
import { diffParts, lineDiff } from "./settings-diff.ts";

const kinds = (before: string, after: string) => lineDiff(before, after).map((line) => `${line.kind[0]} ${line.text}`);

describe("tallied.yml's diff", () => {
  test("keeps unchanged lines and shows a changed line as removed then added", () => {
    expect(kinds("a\nb\nc\n", "a\nB\nc\n")).toEqual(["s a", "r b", "a B", "s c"]);
  });

  test("shows lines added and removed, with their numbers in their own file", () => {
    const lines = lineDiff("a\nb\n", "a\nx\nb\ny\n");
    expect(lines.map((line) => [line.kind, line.text, line.line])).toEqual([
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

  test("shows a very large file as replaced whole, rather than working out every pair of lines", () => {
    const big = (mark: string) => Array.from({ length: 2500 }, (_, i) => `${mark}${i}`).join("\n");
    const lines = lineDiff(big("a"), big("b"));
    expect(lines.filter((line) => line.kind === "removed")).toHaveLength(2500);
    expect(lines.filter((line) => line.kind === "added")).toHaveLength(2500);
  });
});
