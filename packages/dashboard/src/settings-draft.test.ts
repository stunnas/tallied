import { describe, expect, test } from "bun:test";
import { publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config } from "@tallied/core/test-data";
import {
  changed,
  draftShown,
  editDraft,
  messageOf,
  openDraft,
  openedShown,
  placeOf,
  publishedShown,
} from "./settings-draft.ts";

// A tallied.yml as an owner keeps it: a comment, a time zone, shared-commit lines and two excluded paths.
const FILE = `# My Tallied settings.
schemaVersion: ${SCHEMA_VERSION}
timezone: America/New_York
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
coAuthoredLines: split
exclude: [docs/**, "*.snap"]
cards:
  preset: ember # warm
`;

const opened = () => {
  const result = openDraft(FILE);
  if (!result.ok) throw new Error("The test file should open.");
  return result.draft;
};

/** The data file a site would publish for core's test config. */
const published = () => publish(collected([], []), config());

describe("openedShown", () => {
  test("shows the settings as the file was opened, whatever the draft has since", () => {
    const draft = editDraft(opened(), [
      { path: ["timezone"], value: "Europe/Berlin" },
      { path: ["exclude"], value: ["dist/**"] },
    ]);
    expect(draftShown(draft)).toMatchObject({ timezone: "Europe/Berlin", exclude: ["dist/**"] });
    expect(openedShown(draft)).toEqual({ ...draftShown(opened()) });
  });
});

describe("openDraft", () => {
  test("a valid tallied.yml opens as a draft with no changes", () => {
    const draft = opened();
    expect(changed(draft)).toBe(false);
    expect(draft.issues).toEqual([]);
    expect(draft.text).toBe(FILE);
  });

  test("a file the run would refuse doesn't open, and says where it's wrong", () => {
    const result = openDraft(FILE.replace("preset: ember", "preset: neon"));
    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toEqual(["/cards/preset"]);
    expect(openDraft("a: [1, 2").ok).toBe(false);
  });
});

describe("editDraft", () => {
  test("an edit changes its field and keeps the rest of the file as written", () => {
    const draft = editDraft(opened(), [{ path: ["coAuthoredLines"], value: "full" }]);
    expect(draft.text).toBe(FILE.replace("coAuthoredLines: split", "coAuthoredLines: full"));
    expect(draft.config.coAuthoredLines).toBe("full");
    expect(changed(draft)).toBe(true);
  });

  test("a default spelled out is no change, and neither is an edit back", () => {
    expect(changed(editDraft(opened(), [{ path: ["countReposYouDontOwn"], value: true }]))).toBe(false);
    const there = editDraft(opened(), [{ path: ["coAuthoredLines"], value: "full" }]);
    expect(changed(editDraft(there, [{ path: ["coAuthoredLines"], value: "split" }]))).toBe(false);
  });

  test("an edit the run would refuse is kept with its issues, and counts as a change", () => {
    const draft = editDraft(opened(), [{ path: ["sources", 0, "label"], value: "source one" }]);
    expect(draft.issues.map((issue) => issue.path)).toEqual(["/sources/0/label"]);
    expect(draft.config.sources[0]?.label).toBe("s1");
    expect(changed(draft)).toBe(true);
    const fixed = editDraft(draft, [{ path: ["sources", 0, "label"], value: "s1" }]);
    expect([fixed.issues, changed(fixed)]).toEqual([[], false]);
  });

  test("an edit with no safe place leaves the draft as it was", () => {
    const draft = opened();
    expect(editDraft(draft, [{ path: ["cards", "preset", "x"], value: 1 }])).toBe(draft);
    expect(editDraft(draft, [{ path: ["exclude", 5], value: "dist/**" }])).toBe(draft);
  });
});

describe("the excluded paths, while the draft has problems", () => {
  test("show the text's own list, so a removal and an add go by the text's places", () => {
    // Path 1 emptied: the draft is refused, and its settings stay the last valid ones.
    let draft = editDraft(opened(), [{ path: ["exclude", 0], value: "" }]);
    expect(draft.issues.length).toBe(1);
    expect(draftShown(draft).exclude).toEqual(["", "*.snap"]);
    draft = editDraft(draft, [{ path: ["exclude", 1] }]);
    expect(draftShown(draft).exclude).toEqual([""]);
    const shown = draftShown(draft).exclude ?? [];
    draft = editDraft(draft, [{ path: ["exclude", shown.length], value: "dist/**" }]);
    expect(draftShown(draft).exclude).toEqual(["", "dist/**"]);
    draft = editDraft(draft, [{ path: ["exclude", 0] }]);
    expect([draft.issues, draftShown(draft).exclude]).toEqual([[], ["dist/**"]]);
  });

  test("are the last valid ones when the text's list isn't a list of paths", () => {
    const draft = editDraft(opened(), [{ path: ["exclude", 0], value: 7 }]);
    expect(draft.issues.length).toBe(1);
    expect(draftShown(draft).exclude).toEqual(["docs/**", "*.snap"]);
  });

  test("start with the first path when the file lists none", () => {
    const none = editDraft(opened(), [{ path: ["exclude"] }]);
    const first = editDraft(none, [{ path: ["exclude", 0], value: "dist/**" }]);
    expect([first.issues, draftShown(first).exclude]).toEqual([[], ["dist/**"]]);
  });

  test("are none when the file lists none", () => {
    const draft = editDraft(opened(), [{ path: ["exclude"] }]);
    expect(draftShown(draft).exclude).toEqual([]);
  });
});

describe("what the page shows", () => {
  test("published settings can't change, and what the site doesn't publish is marked unknown", () => {
    const shown = publishedShown(published());
    expect(shown.editable).toBe(false);
    expect(shown.sources).toEqual([{ label: "s1", secret: "TALLIED_SOURCE_1" }]);
    expect([shown.exclude, shown.coAuthoredLines, shown.countReposYouDontOwn, shown.scheduleHour]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  test("the time zone shows only when tallied.yml sets one", () => {
    const file = published();
    expect(publishedShown(file).timezone).toBeUndefined();
    // A run counts in the zone tallied.yml sets, and says it was set.
    expect(publishedShown({ ...file, timezone: "Europe/Berlin", timezoneSet: true }).timezone).toBe("Europe/Berlin");
  });

  test("the schedule's hour: the default until set, then the set hour, and back again when unset", () => {
    const set = editDraft(opened(), [{ path: ["schedule", "hour"], value: 22 }]);
    expect(draftShown(set).scheduleHour).toBe(22);
    expect(set.text).toContain("schedule:\n  hour: 22");
    expect(set.issues).toEqual([]);
    const unset = editDraft(set, [{ path: ["schedule", "hour"] }]);
    expect(draftShown(unset).scheduleHour).toBe("default");
    // The emptied schedule map goes with it, so the file reads as it did.
    expect(unset.text).not.toContain("schedule");
    expect(changed(unset)).toBe(false);
  });

  test("an hour the run would refuse shows the last one it would take, with the issue named", () => {
    const wrong = editDraft(opened(), [{ path: ["schedule", "hour"], value: 24 }]);
    expect(draftShown(wrong).scheduleHour).toBe(6);
    expect(wrong.issues.map((issue) => issue.path)).toContain("/schedule/hour");
    const set = editDraft(opened(), [{ path: ["schedule", "hour"], value: 22 }]);
    const thenWrong = editDraft(set, [{ path: ["schedule", "hour"], value: 24 }]);
    expect(draftShown(thenWrong).scheduleHour).toBe(22);
    expect(draftShown(editDraft(set, [{ path: ["schedule", "hour"], value: "22" }])).scheduleHour).toBe(22);
  });

  test("a draft shows every setting, and can change", () => {
    expect(draftShown(opened())).toEqual({
      editable: true,
      sources: [{ label: "s1", secret: "TALLIED_SOURCE_1" }],
      timezone: "America/New_York",
      scheduleHour: "default",
      countReposYouDontOwn: true,
      coAuthoredLines: "split",
      exclude: ["docs/**", "*.snap"],
    });
  });
});

describe("where an issue is, and what's wrong, in words", () => {
  test("a place reads as its keys, with a list's items counted from 1", () => {
    expect(placeOf("")).toBe("The file");
    expect(placeOf("/groups/0/sources/1")).toBe("groups › item 1 › sources › item 2");
    expect(placeOf("/cards/languageColorOverrides/C~1C++")).toBe("cards › languageColorOverrides › C/C++");
    expect(placeOf("/a~0b")).toBe("a~b");
  });

  test("a pattern the schema quotes reads as a plain sentence; other messages stay", () => {
    expect(messageOf('must match pattern "^(?=.*\\S)[^\\x00]{1,200}$"')).toBe("isn't in a form this setting takes");
    expect(messageOf("names no source in sources")).toBe("names no source in sources");
  });
});
