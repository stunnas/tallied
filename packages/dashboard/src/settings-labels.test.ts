import { describe, expect, test } from "bun:test";
import { listed, numbersText, plural, rowLevelText } from "./settings-labels.ts";

describe("Settings' words", () => {
  test("numbers in words, smallest first", () => {
    expect(numbersText([])).toBe("");
    expect(numbersText([2])).toBe("2");
    expect(numbersText([3, 2])).toBe("2 and 3");
    expect(numbersText([4, 1, 2])).toBe("1, 2 and 4");
  });

  test("lists and counts", () => {
    expect(listed(["a", "b", "c"])).toBe("a, b and c");
    expect(plural(1, "commit")).toBe("1 commit");
    expect(plural(1204, "line changed", "lines changed")).toBe("1,204 lines changed");
  });

  test("a row's level: its own, or Default with the rows' level", () => {
    expect(rowLevelText({ level: "counts", show: "counts" })).toBe("Counts");
    expect(rowLevelText({ level: "default", show: "lines" })).toBe("Default (Lines)");
  });
});
