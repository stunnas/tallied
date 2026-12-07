import { describe, expect, test } from "bun:test";
import { tabFor } from "./tabs.ts";

describe("tabFor", () => {
  test("the arrows step and wrap around at either end", () => {
    expect(tabFor("ArrowRight", 0, 7)).toBe(1);
    expect(tabFor("ArrowRight", 6, 7)).toBe(0);
    expect(tabFor("ArrowLeft", 3, 7)).toBe(2);
    expect(tabFor("ArrowLeft", 0, 7)).toBe(6);
  });

  test("Home and End go to the first and last tab", () => {
    expect(tabFor("Home", 4, 7)).toBe(0);
    expect(tabFor("End", 1, 7)).toBe(6);
  });

  test("other keys, or no tabs, move nothing", () => {
    expect(tabFor("Enter", 2, 7)).toBeUndefined();
    expect(tabFor("ArrowDown", 2, 7)).toBeUndefined();
    expect(tabFor("ArrowRight", 0, 0)).toBeUndefined();
  });
});
