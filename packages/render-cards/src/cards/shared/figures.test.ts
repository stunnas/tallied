import { describe, expect, test } from "bun:test";
import { pickFigures } from "./figures.ts";

describe("pickFigures", () => {
  const list = [
    { label: "Stars", value: "3" },
    { label: "Releases", value: "1" },
    { label: "Test share", value: "40%" },
  ];

  test("returns the figures in the order of the labels asked for, not the list's", () => {
    expect(pickFigures(list, ["Test share", "Stars"]).map((f) => f.value)).toEqual(["40%", "3"]);
  });

  test("a label the list doesn't have throws, so a typo fails at once", () => {
    expect(() => pickFigures(list, ["Nope"])).toThrow("No figure labelled Nope.");
  });
});
