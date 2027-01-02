import { describe, expect, test } from "bun:test";
import { publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config } from "@tallied/core/test-data";
import {
  changed,
  draftShown,
  editDraft,
  HISTORY_LIMIT,
  messageOf,
  openDraft,
  openedShown,
  placeOf,
  publishedShown,
  reopenDraft,
  undoDraft,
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

describe("Undo", () => {
  test("each edit keeps the text before it, and Undo steps back through them in turn", () => {
    const one = editDraft(opened(), [{ path: ["coAuthoredLines"], value: "full" }]);
    const two = editDraft(one, [{ path: ["timezone"], value: "Europe/Berlin" }]);
    expect(two.history).toEqual([FILE, one.text]);
    const back = undoDraft(two);
    expect(back.text).toBe(one.text);
    expect(back.config.timezone).toBe("America/New_York");
    expect(back.history).toEqual([FILE]);
    const start = undoDraft(back);
    expect(start.text).toBe(FILE);
    expect(changed(start)).toBe(false);
    expect(undoDraft(start)).toBe(start);
  });

  test("an edit that changes nothing adds nothing to undo", () => {
    expect(editDraft(opened(), [{ path: ["coAuthoredLines"], value: "split" }]).history).toEqual([]);
  });

  test("undoing back to a text the run would refuse shows it with its issues and the last valid settings", () => {
    const bad = editDraft(opened(), [{ path: ["cards", "preset"], value: "neon" }]);
    const after = editDraft(bad, [{ path: ["coAuthoredLines"], value: "full" }]);
    const back = undoDraft(after);
    expect(back.text).toBe(bad.text);
    expect(back.issues.map((issue) => issue.path)).toEqual(["/cards/preset"]);
    expect(back.config.coAuthoredLines).toBe("split");
  });

  test("keeps at most the newest edits", () => {
    let draft = opened();
    for (let i = 0; i <= HISTORY_LIMIT; i++) draft = editDraft(draft, [{ path: ["exclude"], value: [`p${i}/**`] }]);
    expect(draft.history.length).toBe(HISTORY_LIMIT);
    expect(draft.history[0]).not.toBe(FILE);
  });
});

describe("reopenDraft", () => {
  test("opens a kept draft as it was: its text, settings, history and the PR it was saved as", () => {
    const edited = editDraft(opened(), [{ path: ["coAuthoredLines"], value: "full" }]);
    const saved = { url: "https://github.com/octo-cat/stats/pull/7", text: edited.text };
    const again = reopenDraft({ original: FILE, text: edited.text, history: edited.history, saved });
    expect(again).toMatchObject({ text: edited.text, history: [FILE], issues: [], saved });
    expect(again?.config.coAuthoredLines).toBe("full");
    expect(again === undefined ? undefined : changed(again)).toBe(true);
  });

  test("a kept text the run would refuse opens with its issues, showing the newest valid settings before it", () => {
    const good = editDraft(opened(), [{ path: ["coAuthoredLines"], value: "full" }]);
    const bad = editDraft(good, [{ path: ["cards", "preset"], value: "neon" }]);
    const again = reopenDraft({ original: FILE, text: bad.text, history: bad.history });
    expect(again?.issues.map((issue) => issue.path)).toEqual(["/cards/preset"]);
    expect(again?.config.coAuthoredLines).toBe("full");
  });

  test("keeps at most the newest edits of a kept history", () => {
    const history = Array.from({ length: HISTORY_LIMIT + 1 }, (_, i) => `${FILE}# ${i}\n`);
    const again = reopenDraft({ original: FILE, text: FILE, history });
    expect(again?.history).toEqual(history.slice(1));
  });

  test("a kept text the run would refuse, with no valid text before it, shows the file as opened", () => {
    const refused = FILE.replace("preset: ember", "preset: neon");
    const again = reopenDraft({ original: FILE, text: refused, history: [refused] });
    expect(again?.issues.map((issue) => issue.path)).toEqual(["/cards/preset"]);
    expect(again?.config).toEqual(opened().opened);
  });

  test("none when the file as opened no longer opens", () => {
    expect(reopenDraft({ original: "a: [1, 2", text: FILE, history: [] })).toBeUndefined();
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
      showCount: false,
      anonymousShow: "everything",
      anonymousRows: [],
      retiredNumbers: [],
      namedOwners: [],
      namedRepos: [],
      firstReviewTimes: false,
      languages: { top: 5, minShare: 0.01, hide: [] },
      groups: {
        implicit: true,
        groups: [{ label: "All", sources: ["s1"], repos: [], countReposYouDontOwn: undefined }],
      },
      cards: {
        layout: "signal",
        preset: "ember",
        mode: "auto",
        languageColors: undefined,
        languageMarks: "logo",
        languageLogos: "respect",
        languageColorOverrides: {},
        trophies: [],
      },
    });
  });
});

describe("the names' settings", () => {
  test("owners and named repos as the text lists them, and the last valid lists while the text's aren't strings", () => {
    const named = editDraft(opened(), [
      { path: ["named", "owners", 0], value: "acme" },
      { path: ["named", "repos", 0], value: "R_kgDOnamed1" },
    ]);
    expect([draftShown(named).namedOwners, draftShown(named).namedRepos]).toEqual([["acme"], ["R_kgDOnamed1"]]);
    const wrong = editDraft(named, [{ path: ["named", "owners", 0], value: 7 }]);
    expect(wrong.issues.length).toBeGreaterThan(0);
    expect(draftShown(wrong).namedOwners).toEqual(["acme"]);
  });
});

describe("the privacy settings", () => {
  test("turning the count on and setting the rows' level adds a private block, keeping the rest as written", () => {
    const edited = editDraft(editDraft(opened(), [{ path: ["private", "showCount"], value: true }]), [
      { path: ["private", "anonymousShow"], value: "counts" },
    ]);
    expect(edited.issues).toEqual([]);
    expect(edited.text.startsWith("# My Tallied settings.")).toBe(true);
    expect(edited.text).toContain("showCount: true");
    expect(edited.text).toContain("anonymousShow: counts");
    expect([draftShown(edited).showCount, draftShown(edited).anonymousShow]).toEqual([true, "counts"]);
    expect(changed(edited)).toBe(true);
  });

  test("the rows' default level is a change even with no rows to follow it, and setting it back isn't", () => {
    const counts = editDraft(opened(), [{ path: ["private", "anonymousShow"], value: "counts" }]);
    expect(changed(counts)).toBe(true);
    expect(changed(editDraft(counts, [{ path: ["private", "anonymousShow"], value: "everything" }]))).toBe(false);
  });

  test("published settings carry the count, but not the rows' default level", () => {
    const shown = publishedShown(published());
    expect([shown.showCount, shown.anonymousShow]).toEqual([false, undefined]);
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

describe("the anonymous rows", () => {
  const ROWS = `${FILE}private:
  anonymousShow: lines
  anonymousRows:
    - id: R_kgDOrow001
      number: 1
    - id: R_kgDOrow002
      number: 3
      show: counts
  retiredNumbers: [2]
`;

  test("a draft lists each row in the file's order, with its own level or Default, and the retired numbers", () => {
    const opened = openDraft(ROWS);
    if (!opened.ok) throw new Error("The test file should open.");
    const shown = draftShown(opened.draft);
    expect(shown.anonymousRows).toEqual([
      { number: 1, id: "R_kgDOrow001", level: "default", show: "lines" },
      { number: 3, id: "R_kgDOrow002", level: "counts", show: "counts" },
    ]);
    expect(shown.retiredNumbers).toEqual([2]);
  });

  test("while the text's list isn't one of rows, the last valid config's rows, at the levels they resolve to", () => {
    const opened = openDraft(ROWS);
    if (!opened.ok) throw new Error("The test file should open.");
    // A row with no number, as a file edited by hand can have: the run refuses it.
    const broken = editDraft(opened.draft, [{ path: ["private", "anonymousRows", 1, "number"] }]);
    expect(broken.issues.length).toBeGreaterThan(0);
    expect(draftShown(broken).anonymousRows).toEqual([
      { number: 1, id: "R_kgDOrow001", level: "lines", show: "lines" },
      { number: 3, id: "R_kgDOrow002", level: "counts", show: "counts" },
    ]);
  });

  test("published settings list each row by number and level, never its ID", () => {
    const file = published();
    const withRow = {
      ...file,
      settings: {
        ...file.settings,
        anonymousRows: [{ id: "R_kgDOrow001", number: 1, show: "lines" as const }],
        retiredNumbers: [2],
      },
    };
    const shown = publishedShown(withRow);
    expect(shown.anonymousRows).toEqual([{ number: 1, id: undefined, level: "lines", show: "lines" }]);
    expect(shown.retiredNumbers).toEqual([2]);
    expect(JSON.stringify(shown)).not.toContain("R_kgDOrow001");
  });
});
