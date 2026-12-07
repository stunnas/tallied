import { describe, expect, test } from "bun:test";
import { dataFileLanguages } from "./language-lines.ts";

const lines = (...names: string[]) => names.map((name) => ({ name, added: 1, removed: 0 }));

describe("dataFileLanguages", () => {
  test("names every language in any group's or repo's row, once", () => {
    const days = [{ languages: lines("TypeScript", "Rust") }, { languages: lines("TypeScript") }] as never;
    const repoDays = [{ languages: lines("Go") }, {}, { languages: lines("Rust") }] as never;
    expect([...dataFileLanguages({ days, repoDays })].sort()).toEqual(["Go", "Rust", "TypeScript"]);
  });

  test("names none in a file with no rows", () => {
    expect(dataFileLanguages({ days: [], repoDays: [] }).size).toBe(0);
  });
});
