import { describe, expect, test } from "bun:test";
import { lookFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config, EXPOSE, ID } from "@tallied/core/test-data";
import {
  changed,
  draftShown,
  editDraft,
  messageOf,
  openDraft,
  placeOf,
  publishedShown,
  showsMore,
} from "./settings-draft.ts";

// A tallied.yml as an owner keeps it: a comment, a group and the look.
const FILE = `# My Tallied settings.
schemaVersion: ${SCHEMA_VERSION}
timezone: America/New_York
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
groups:
  - label: Studio
    sources: [s1]
    repos: [${ID.listed}]
coAuthoredLines: split
cards:
  preset: ember # warm
`;

const opened = () => {
  const result = openDraft(FILE);
  if (!result.ok) throw new Error("The test file should open.");
  return result.draft;
};

/** What the site would publish for a config: its data file's approved settings and its look file. */
const published = (extra: Record<string, unknown> = {}) => {
  const resolved = config(extra);
  return { file: publish(collected([], []), resolved), look: lookFile(resolved, "octo-cat") };
};

describe("openDraft", () => {
  test("a valid tallied.yml opens as a draft with no changes", () => {
    const draft = opened();
    expect(changed(draft)).toBe(false);
    expect(draft.issues).toEqual([]);
    expect(draft.config.cards.preset).toBe("ember");
  });

  test("a file the run would refuse doesn't open, and says where it's wrong", () => {
    const result = openDraft(FILE.replace("preset: ember", "preset: neon"));
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toEqual(["/cards/preset"]);
    expect(openDraft("a: [1, 2").ok).toBe(false);
  });
});

describe("editDraft", () => {
  test("an edit changes its field and keeps the rest of the file as written", () => {
    const draft = editDraft(opened(), [{ path: ["cards", "preset"], value: "forest" }]);
    expect(draft.text).toBe(FILE.replace("preset: ember", "preset: forest"));
    expect(draft.config.cards.preset).toBe("forest");
    expect(changed(draft)).toBe(true);
  });

  test("a default spelled out is no change", () => {
    expect(changed(editDraft(opened(), [{ path: ["countReposYouDontOwn"], value: true }]))).toBe(false);
  });

  test("an edit back to the file as opened has no changes", () => {
    const there = editDraft(opened(), [{ path: ["cards", "preset"], value: "forest" }]);
    const back = editDraft(there, [{ path: ["cards", "preset"], value: "ember" }]);
    expect(changed(back)).toBe(false);
  });

  test("an edit the run would refuse is kept with its issues, and the settings shown stay the last valid ones", () => {
    const draft = editDraft(opened(), [{ path: ["groups", 0, "sources", 0], value: "s9" }]);
    expect(draft.issues.map((issue) => issue.path)).toEqual(["/groups/0/sources/0"]);
    expect(draft.config.groups[0]?.sources).toEqual(["s1"]);
    const fixed = editDraft(draft, [{ path: ["groups", 0, "sources", 0], value: "s1" }]);
    expect(fixed.issues).toEqual([]);
    expect(changed(fixed)).toBe(false);
  });

  test("an edit with no safe place leaves the draft as it was", () => {
    const draft = opened();
    expect(editDraft(draft, [{ path: ["cards", "preset", "x"], value: 1 }])).toBe(draft);
  });
});

describe("showsMore", () => {
  test("is empty while the draft shows only what's approved", () => {
    const { file } = published();
    const draft = editDraft(opened(), [{ path: ["groups"], value: [{ label: "Studio", sources: ["s1"] }] }]);
    expect(showsMore(draft, file.settings)).toEqual([]);
  });

  test("names each change the run would hold for approval, by its place in tallied.yml", () => {
    const { file } = published();
    const draft = editDraft(opened(), [
      { path: ["named", "repos"], value: [ID.named] },
      { path: ["private", "showCount"], value: true },
    ]);
    expect(showsMore(draft, file.settings)).toEqual([
      { kind: "named-repo", path: "/named/repos/0" },
      { kind: "show-count", path: "/private/showCount" },
    ]);
  });
});

describe("what the page shows", () => {
  test("published settings can't change, and what the site doesn't publish is marked unknown", () => {
    const { file, look } = published(EXPOSE);
    const shown = publishedShown(file, look);
    expect(shown.editable).toBe(false);
    expect(shown.groups.map((group) => group.label)).toEqual(["Studio", "Client", "Personal"]);
    expect(shown.groups[0]?.sources).toBeUndefined();
    expect(shown.exclude).toBeUndefined();
    expect(shown.coAuthoredLines).toBeUndefined();
    expect(shown.named.repos).toEqual([ID.named]);
    expect(shown.anonymousRows).toEqual([{ id: ID.anon, number: 1, show: "everything" }]);
    expect(shown.cards.preset).toBe("signal");
  });

  test("the time zone shows only when tallied.yml sets one", () => {
    const { file, look } = published();
    expect(publishedShown(file, look).timezone).toBeUndefined();
    // A run counts in the zone tallied.yml sets, and says it was set.
    const set = { ...file, timezone: "Europe/Berlin", timezoneSet: true };
    expect(publishedShown(set, look).timezone).toBe("Europe/Berlin");
  });

  test("a draft shows every setting, and can change", () => {
    const shown = draftShown(opened());
    expect(shown.editable).toBe(true);
    expect(shown.groups[0]).toEqual({
      label: "Studio",
      sources: ["s1"],
      repos: [ID.listed],
      countReposYouDontOwn: true,
    });
    expect(shown.coAuthoredLines).toBe("split");
    expect(shown.timezone).toBe("America/New_York");
  });
});

describe("where an issue is, and what's wrong, in words", () => {
  test("a place reads as its keys, with a list's items counted from 1", () => {
    expect(placeOf("")).toBe("The file");
    expect(placeOf("/groups/0/sources/1")).toBe("groups › item 1 › sources › item 2");
    expect(placeOf("/cards/languageColorOverrides/C~1C++")).toBe("cards › languageColorOverrides › C/C++");
  });

  test("a pattern the schema quotes reads as a plain sentence; other messages stay", () => {
    expect(messageOf('must match pattern "^(?=.*\\S)[^\\x00]{1,200}$"')).toBe("isn't in a form this setting takes");
    expect(messageOf("names no source in sources")).toBe("names no source in sources");
  });
});
