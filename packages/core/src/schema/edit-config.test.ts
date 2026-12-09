import { describe, expect, test } from "bun:test";
import { editConfig } from "./edit-config.ts";
import { readConfig } from "./read-config.ts";

// A tallied.yml written the way people write one: comments, a flow list, quotes, and a line longer than YAML's usual
// fold.
const FILE = `# Tallied's settings.
schemaVersion: 0.9.0
timezone: "America/New_York"
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1 # the run App's key
# Owners shown by name: their public repos appear by name. Private repos stay unnamed either way, whatever else is set.
named:
  owners: [acme-studio, octo-org]
cards:
  preset: signal
`;

describe("editConfig", () => {
  test("no edit gives the text back unchanged", () => {
    expect(editConfig(FILE, [])).toBe(FILE);
  });

  test("an edit changes only its line, and the rest stays as written", () => {
    const edited = editConfig(FILE, [{ path: ["cards", "preset"], value: "ember" }]);
    expect(edited).toBe(FILE.replace("preset: signal", "preset: ember"));
  });

  test("a value's comment stays with the value that replaces it", () => {
    expect(editConfig(FILE, [{ path: ["sources", 0, "secret"], value: "TALLIED_SOURCE_2" }])).toBe(
      FILE.replace("secret: TALLIED_SOURCE_1 #", "secret: TALLIED_SOURCE_2 #"),
    );
  });

  test("a new field goes in its map, and a missing map is made", () => {
    const edited = editConfig(FILE, [
      { path: ["cards", "mode"], value: "dark" },
      { path: ["private", "showCount"], value: true },
    ]);
    expect(edited).toBe(
      `${FILE.replace("  preset: signal\n", "  preset: signal\n  mode: dark\n")}private:\n  showCount: true\n`,
    );
    expect(readConfig(edited ?? "").ok).toBe(true);
  });

  test("a list is set whole, and a list item by its index", () => {
    expect(editConfig(FILE, [{ path: ["named", "owners", 1], value: "octo-cat" }])).toBe(
      FILE.replace("[acme-studio, octo-org]", "[acme-studio, octo-cat]"),
    );
    const set = editConfig(FILE, [{ path: ["cards", "trophies"], value: ["night-owl", "polyglot"] }]);
    expect(set).toContain("  trophies:\n    - night-owl\n    - polyglot\n");
  });

  test("a removal takes the maps and lists it leaves empty, with their comments, and nothing else", () => {
    const removed = editConfig(FILE, [{ path: ["named", "owners", 1] }, { path: ["named", "owners", 0] }]);
    expect(removed).toBe(FILE.replace(/# Owners.*\nnamed:\n.*\n/, ""));
    expect(editConfig(FILE, [{ path: ["no", "such", "field"] }])).toBe(FILE);
  });

  test("text that readConfig wouldn't parse, or that isn't a map, isn't edited", () => {
    for (const text of ["a: [1, 2", "a: 1\na: 2\n", "- just\n- a list\n", "just text", "a: !custom 1\n"]) {
      expect(editConfig(text, [{ path: ["cards", "preset"], value: "ember" }])).toBeUndefined();
    }
    expect(editConfig(FILE, [{ path: [], value: {} }])).toBeUndefined();
    // Through a plain value: cards.preset is a string, so it has no field to set or remove.
    expect(editConfig(FILE, [{ path: ["cards", "preset", "x"], value: 1 }])).toBeUndefined();
    expect(editConfig(FILE, [{ path: ["timezone", "x"] }])).toBeUndefined();
  });

  test("an empty file becomes a map", () => {
    expect(editConfig("", [{ path: ["timezone"], value: "UTC" }])).toBe("timezone: UTC\n");
  });
});
