import { describe, expect, test } from "bun:test";
import {
  type DataFile,
  lookFile,
  MAX_LANGUAGE_COLOR_OVERRIDES,
  publish,
  SCHEMA_VERSION,
  shownTrophies,
  TROPHY_IDS,
  trophies,
} from "@tallied/core";
import { collected, config, day, ID, repo } from "@tallied/core/test-data";
import {
  byPreset,
  type CardSettings,
  cardsSummary,
  cardTrophies,
  colorChoices,
  colorsEdits,
  languageColorsOf,
  levelWords,
  lookEdit,
  overrideEdit,
  parseColor,
  pickTrophy,
  presetName,
  roomForColor,
  shelf,
  swapTrophies,
  trophiesEdit,
  trophiesText,
} from "./settings-cards.ts";
import { draftShown, editDraft, openDraft, openedShown, publishedShown } from "./settings-draft.ts";
import { marksOf } from "./settings-marks.ts";
import { changesBetween } from "./settings-summary.ts";

const FILE = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
cards:
  preset: forest
`;

const draft = () => {
  const opened = openDraft(FILE);
  if (!opened.ok) throw new Error("The test file should open.");
  return opened.draft;
};

/** A public repo with a few days in TypeScript and Rust, so some trophies are earned and most aren't. */
function file(): DataFile {
  return publish(
    collected(
      [repo(ID.pub, "octo-cat/site", false, ["Studio"])],
      [day("2026-11-10", ID.pub, 30, "TypeScript"), day("2026-11-11", ID.pub, 12, "Rust")],
    ),
    config(),
  );
}

const cardsOf = (d: ReturnType<typeof draft>): CardSettings => {
  const cards = draftShown(d).cards;
  if (cards === undefined) throw new Error("A draft always has its card settings.");
  return cards;
};

describe("the look", () => {
  test("a draft shows tallied.yml's card settings, with the defaults for those it leaves out", () => {
    expect(cardsOf(draft())).toEqual({
      layout: "signal",
      preset: "forest",
      mode: "auto",
      languageColors: undefined,
      languageMarks: "logo",
      languageLogos: "respect",
      languageColorOverrides: {},
      trophies: [],
    });
  });

  test("signed out, the section shows cards/look.json's settings; before it's read, none", () => {
    const published = file();
    const look = lookFile(
      { ...config(), cards: { ...config().cards, preset: "ember", trophies: ["polyglot"] } },
      "octo-cat",
    );
    expect(publishedShown(published, look).cards).toMatchObject({ preset: "ember", trophies: ["polyglot"] });
    expect(publishedShown(published).cards).toBeUndefined();
  });

  test("layout, preset, mode, marks and logos are each written where tallied.yml keeps them", () => {
    const edited = editDraft(draft(), [
      lookEdit("layout", "ledger"),
      lookEdit("preset", "deep-sea"),
      lookEdit("mode", "dark"),
      lookEdit("languageMarks", "square"),
      lookEdit("languageLogos", "recolor"),
    ]);
    expect(edited.issues).toEqual([]);
    expect(cardsOf(edited)).toMatchObject({
      layout: "ledger",
      preset: "deep-sea",
      mode: "dark",
      languageMarks: "square",
      languageLogos: "recolor",
    });
  });

  test("a preset reads as its name, and the section list says the preset and the mode", () => {
    expect(presetName("deep-sea")).toBe("Deep sea");
    expect(presetName("high-contrast")).toBe("High contrast");
    expect(cardsSummary(cardsOf(draft()))).toBe("Forest · Auto");
  });
});

describe("language colors", () => {
  test("left out, Monochrome and High contrast take the preset's, and every other preset each language's own", () => {
    expect(byPreset("monochrome")).toBe("preset");
    expect(byPreset("high-contrast")).toBe("preset");
    expect(byPreset("forest")).toBe("language");
    expect(languageColorsOf(cardsOf(draft()))).toBe("language");
  });

  test("the preset's own choice leaves the setting out, so a later preset decides again; the other is written", () => {
    const opened = draft();
    const preset = editDraft(opened, colorsEdits(cardsOf(opened), "preset"));
    expect(cardsOf(preset).languageColors).toBe("preset");
    expect(preset.text).toContain("languageColors: preset");
    const back = editDraft(preset, colorsEdits(cardsOf(preset), "language"));
    expect(cardsOf(back).languageColors).toBeUndefined();
    expect(back.text).not.toContain("languageColors");
    const mono = editDraft(back, [lookEdit("preset", "monochrome")]);
    expect(languageColorsOf(cardsOf(mono))).toBe("preset");
  });

  test("a color is #rrggbb, with or without #, in either case, read as lower case", () => {
    expect(parseColor("#3178C6")).toBe("#3178c6");
    expect(parseColor(" 3178c6 ")).toBe("#3178c6");
    expect(parseColor("#317")).toBeUndefined();
    expect(parseColor("blue")).toBeUndefined();
  });

  test("a language's own color is added, changed and taken away by name", () => {
    const added = editDraft(draft(), [overrideEdit("TypeScript", "#3178c6"), overrideEdit("Rust", "#f46623")]);
    expect(added.issues).toEqual([]);
    expect(cardsOf(added).languageColorOverrides).toEqual({ TypeScript: "#3178c6", Rust: "#f46623" });
    const changed = editDraft(added, [overrideEdit("Rust", "#ff0000")]);
    expect(cardsOf(changed).languageColorOverrides).toEqual({ TypeScript: "#3178c6", Rust: "#ff0000" });
    const removed = editDraft(changed, [overrideEdit("TypeScript", undefined), overrideEdit("Rust", undefined)]);
    expect(cardsOf(removed).languageColorOverrides).toEqual({});
    expect(removed.text).not.toContain("languageColorOverrides");
  });

  test("the languages that can take one are the year's, then Other, less those that have one", () => {
    const year = [{ name: "TypeScript" }, { name: "Rust" }, { name: "Other" }];
    const cards = { ...cardsOf(draft()), languageColorOverrides: { Rust: "#f46623" } };
    expect(colorChoices(year, cards)).toEqual(["TypeScript", "Other"]);
    expect(colorChoices([], cardsOf(draft()))).toEqual(["Other"]);
  });

  test("there's room for another color until the file's limit", () => {
    const full = Object.fromEntries(
      Array.from({ length: MAX_LANGUAGE_COLOR_OVERRIDES }, (_, i) => [`L${i}`, "#000000"]),
    );
    expect(roomForColor(cardsOf(draft()))).toBe(true);
    expect(roomForColor({ ...cardsOf(draft()), languageColorOverrides: full })).toBe(false);
  });
});

describe("the trophies", () => {
  test("choosing one adds it at the end, choosing it again takes it off, and a fourth has no room", () => {
    expect(pickTrophy([], "polyglot")).toEqual(["polyglot"]);
    expect(pickTrophy(["polyglot", "night-owl"], "polyglot")).toEqual(["night-owl"]);
    expect(pickTrophy(["a", "b", "c"], "d")).toBeUndefined();
    expect(pickTrophy(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  test("two places swap; a place with no trophy changes nothing", () => {
    expect(swapTrophies(["a", "b", "c"], 0, 2)).toEqual(["c", "b", "a"]);
    expect(swapTrophies(["a", "b"], 0, 2)).toEqual(["a", "b"]);
  });

  test("the picked trophies are written in order, and none leaves the setting out", () => {
    const picked = editDraft(draft(), [trophiesEdit(["night-owl", "polyglot"])]);
    expect(picked.issues).toEqual([]);
    expect(cardsOf(picked).trophies).toEqual(["night-owl", "polyglot"]);
    const cleared = editDraft(picked, [trophiesEdit([])]);
    expect(cardsOf(cleared).trophies).toEqual([]);
    expect(cleared.text).not.toContain("trophies");
  });

  test("the shelf holds every trophy in core's order, each picked one with its place", () => {
    const all = shelf(file(), ["night-owl", "polyglot"]);
    expect(all.map((entry) => entry.trophy.id)).toEqual([...TROPHY_IDS]);
    expect(all.find((entry) => entry.trophy.id === "night-owl")?.place).toBe(1);
    expect(all.find((entry) => entry.trophy.id === "polyglot")?.place).toBe(2);
    expect(all.filter((entry) => entry.place !== undefined)).toHaveLength(2);
    for (const entry of all) expect(entry.earned).toBe(entry.trophy.level > 0);
  });

  test("a level in words, as the Overview's tiles say it", () => {
    const [one] = trophies(file());
    if (one === undefined) throw new Error("There are trophies.");
    expect(levelWords({ ...one, level: 0, withheld: [] })).toBe("Not yet");
    expect(levelWords({ ...one, level: 1, maxLevel: 1, withheld: [] })).toBe("Earned");
    expect(levelWords({ ...one, level: 3, maxLevel: 5, withheld: [] })).toBe("Level 3 of 5");
    expect(levelWords({ ...one, level: 0, withheld: ["firstReviewTimes"] })).toBe("Needs a setting");
  });

  test("the card shows the picked ones it would, as core picks them: an unearned one is left out, not replaced", () => {
    const published = file();
    const all = trophies(published);
    const earned = all.find((trophy) => trophy.level > 0);
    const unearned = all.find((trophy) => trophy.level === 0);
    if (earned === undefined || unearned === undefined) throw new Error("The file should earn some but not all.");
    expect(cardTrophies(published, [unearned.id, earned.id])).toEqual([earned.name]);
    expect(cardTrophies(published, [])).toEqual(shownTrophies(all).map((trophy) => trophy.name));
  });

  test("the picked trophies in words: their names in order, or the default", () => {
    expect(trophiesText([])).toBe("Your highest");
    expect(trophiesText(["night-owl", "polyglot"])).toBe("Night Owl, Polyglot");
  });
});

describe("Review and save", () => {
  test("each card setting the draft changes, in the section's words, with no mark", () => {
    const opened = draft();
    const edited = editDraft(opened, [
      lookEdit("layout", "instrument"),
      lookEdit("preset", "ember"),
      lookEdit("mode", "light"),
      ...colorsEdits(cardsOf(opened), "preset"),
      lookEdit("languageMarks", "square"),
      lookEdit("languageLogos", "recolor"),
      overrideEdit("Go", "#00add8"),
      trophiesEdit(["polyglot"]),
    ]);
    expect(changesBetween(openedShown(edited), draftShown(edited))).toEqual([
      { name: "Layout", from: "Signal", to: "Instrument" },
      { name: "Preset", from: "Forest", to: "Ember" },
      { name: "Mode", from: "Auto", to: "Light" },
      { name: "Language colors", from: "Each language's own", to: "The preset's" },
      { name: "Language marks", from: "Logo", to: "Square" },
      { name: "Logos", from: "Keep their own colors", to: "Recolor every logo" },
      { name: "Color for Go", from: undefined, to: "#00add8" },
      { name: "Trophies on the profile card", from: "Your highest", to: "Polyglot" },
    ]);
    expect(marksOf(edited, file().settings)).toEqual([]);
  });

  test("a color changed or taken away is listed too", () => {
    const withColor = editDraft(draft(), [overrideEdit("Go", "#00add8")]);
    const opened = openDraft(withColor.text);
    if (!opened.ok) throw new Error("The edited file should open.");
    const changed = editDraft(opened.draft, [overrideEdit("Go", "#111111")]);
    expect(changesBetween(openedShown(changed), draftShown(changed))).toEqual([
      { name: "Color for Go", from: "#00add8", to: "#111111" },
    ]);
    const removed = editDraft(opened.draft, [overrideEdit("Go", undefined)]);
    expect(changesBetween(openedShown(removed), draftShown(removed))).toEqual([
      { name: "Color for Go", from: "#00add8", to: undefined },
    ]);
  });
});
