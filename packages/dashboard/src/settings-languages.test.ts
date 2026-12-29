import { describe, expect, test } from "bun:test";
import { type DataFile, lookFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config, day, ID, repo } from "@tallied/core/test-data";
import { draftShown, editDraft, openDraft, openedShown, publishedShown } from "./settings-draft.ts";
import {
  cardNames,
  hiddenElsewhere,
  hideEdits,
  languageRows,
  parsePercent,
  parseWhole,
  percentText,
  previewNote,
  shareText,
  showEdits,
  yearLanguages,
} from "./settings-languages.ts";
import { languageMarks, marksOf } from "./settings-marks.ts";
import { strangers } from "./settings-strangers.ts";
import { changesBetween } from "./settings-summary.ts";

/**
 * A public repo whose year has six languages, each day's lines 11 * n: TypeScript 120, Rust 20, Go 15, Python
 * 10, Shell 8 and CSS 1, so CSS is under 1% of the 174 * 11 lines, and one day long before the year, in Perl.
 */
function languagesFile(): DataFile {
  const counts: readonly [string, number][] = [
    ["TypeScript", 120],
    ["Rust", 20],
    ["Go", 15],
    ["Python", 10],
    ["Shell", 8],
    ["CSS", 1],
  ];
  const days = counts.map(([language, n], i) => day(`2026-11-${String(10 + i).padStart(2, "0")}`, ID.pub, n, language));
  return publish(
    collected([repo(ID.pub, "octo-cat/site", false, ["Studio"])], [day("2025-01-02", ID.pub, 5, "Perl"), ...days]),
    config(),
  );
}

const SETTINGS = { top: 5, minShare: 0.01, hide: [] as string[] };

const FILE = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
languages:
  hide: [HTML]
`;

const draft = () => {
  const opened = openDraft(FILE);
  if (!opened.ok) throw new Error("The test file should open.");
  return opened.draft;
};

describe("the year's languages", () => {
  test("every language over the past year, largest first, each with its share; a language before the year isn't one", () => {
    const year = yearLanguages(languagesFile());
    expect(year.map((language) => language.name)).toEqual(["TypeScript", "Rust", "Go", "Python", "Shell", "CSS"]);
    expect(year[0]?.share).toBeCloseTo(120 / 174);
    expect(year[0]?.lines).toBe(120 * 11);
    expect(year.reduce((sum, language) => sum + language.share, 0)).toBeCloseTo(1);
  });

  test("a file with no lines has none", () => {
    const file = publish(collected([repo(ID.pub, "octo-cat/site", false, ["Studio"])], []), config());
    expect(yearLanguages(file)).toEqual([]);
  });
});

describe("the list's rows", () => {
  const file = languagesFile();
  const year = yearLanguages(file);
  /** The rows, with the cards' own pick for the settings, as the section works them out. */
  const rowsFor = (settings: typeof SETTINGS, openedHide: readonly string[] | undefined) =>
    languageRows(year, settings, openedHide, cardNames(file, settings));

  test("signed out, a language is shown or hidden, and each has its place on the cards, which name at most 4", () => {
    const rows = rowsFor({ ...SETTINGS, hide: ["Rust"] }, undefined);
    expect(rows.map((row) => [row.name, row.state, row.place])).toEqual([
      ["TypeScript", "shown", "named"],
      ["Rust", "hidden", "hidden"],
      ["Go", "shown", "named"],
      ["Python", "shown", "named"],
      // Rust's place goes to the next, and the cards have room for 4 whatever Languages before Other says.
      ["Shell", "shown", "named"],
      ["CSS", "shown", "below"],
    ]);
  });

  test("past the top: a language with share enough but no room counts in Other", () => {
    const rows = rowsFor({ ...SETTINGS, top: 3 }, undefined);
    expect(rows.find((row) => row.name === "Python")?.place).toBe("past-top");
  });

  test("on a draft: newly hidden, shown again, and hidden as before", () => {
    const rows = rowsFor({ ...SETTINGS, hide: ["Shell", "Go"] }, ["Go", "Rust"]);
    const state = (name: string) => rows.find((row) => row.name === name)?.state;
    expect(state("Shell")).toBe("hiding");
    expect(state("Rust")).toBe("showing");
    expect(state("Go")).toBe("hidden");
    expect(state("TypeScript")).toBe("shown");
  });

  test("the hidden languages the year doesn't have, in tallied.yml's order", () => {
    expect(hiddenElsewhere(year, ["Perl", "Rust", "HTML"])).toEqual(["Perl", "HTML"]);
  });
});

describe("the preview", () => {
  const file = languagesFile();

  test("names what the Languages card would, and which language moved up for a hidden one", () => {
    const named = cardNames(file, { ...SETTINGS, hide: ["Rust"] });
    expect(named).toEqual(["TypeScript", "Go", "Python", "Shell", "Other"]);
    const unhidden = cardNames(file, SETTINGS);
    expect(unhidden).toEqual(["TypeScript", "Rust", "Go", "Python", "Other"]);
    expect(previewNote(named, unhidden, ["Rust"])).toBe(
      "Rust hidden, so Shell moves up. Hidden languages still count in every total and in Other.",
    );
  });

  test("with nothing hidden, or a hidden language the cards wouldn't name anyway, it says only that they still count", () => {
    const unhidden = cardNames(file, SETTINGS);
    expect(previewNote(unhidden, unhidden, [])).toBe("Hidden languages still count in every total and in Other.");
    const css = cardNames(file, { ...SETTINGS, hide: ["CSS"] });
    expect(previewNote(css, unhidden, ["CSS"])).toBe("Hidden languages still count in every total and in Other.");
  });

  test("two hidden at once are both named, and only a language over the smallest share moves up", () => {
    const named = cardNames(file, { ...SETTINGS, hide: ["Rust", "Go"] });
    expect(previewNote(named, cardNames(file, SETTINGS), ["Rust", "Go"])).toBe(
      "Rust and Go hidden, so Shell moves up. Hidden languages still count in every total and in Other.",
    );
    const both = cardNames(file, { ...SETTINGS, minShare: 0, hide: ["Rust", "Go"] });
    expect(previewNote(both, cardNames(file, { ...SETTINGS, minShare: 0 }), ["Rust", "Go"])).toBe(
      "Rust and Go hidden, so Shell and CSS move up. Hidden languages still count in every total and in Other.",
    );
  });
});

describe("the fields", () => {
  test("a percentage reads with or without its sign, and anything else doesn't", () => {
    expect(parsePercent("1%")).toBe(0.01);
    expect(parsePercent(" 0.5 % ")).toBe(0.005);
    expect(parsePercent("0.7")).toBe(0.007);
    expect(parsePercent(".5")).toBe(0.005);
    expect(parsePercent("20")).toBe(0.2);
    for (const wrong of ["", "%", "1%%", "-1", "one", "1,5"]) expect(parsePercent(wrong)).toBeUndefined();
  });

  test("a whole number reads, and anything else doesn't", () => {
    expect(parseWhole("5")).toBe(5);
    expect(parseWhole(" 12 ")).toBe(12);
    for (const wrong of ["", "4.5", "-3", "five"]) expect(parseWhole(wrong)).toBeUndefined();
  });

  test("shares and percentages in words", () => {
    expect(shareText(120 / 174)).toBe("69.0%");
    expect(percentText(0.01)).toBe("1%");
    expect(percentText(0.005)).toBe("0.5%");
    expect(percentText(0)).toBe("0%");
  });
});

describe("the draft's languages", () => {
  test("the hidden languages as the text lists them, and signed out as cards/look.json publishes them", () => {
    const hidden = editDraft(draft(), [{ path: ["languages", "hide", 1], value: "Shell" }]);
    expect(draftShown(hidden).languages).toEqual({ top: 5, minShare: 0.01, hide: ["HTML", "Shell"] });
    expect(openedShown(hidden).languages?.hide).toEqual(["HTML"]);
    const file = languagesFile();
    expect(publishedShown(file).languages).toBeUndefined();
    const look = { top: 4, minShare: 0.02, hide: ["Go"] };
    expect(publishedShown(file, lookFile(config({ languages: look }), "octo-cat")).languages).toEqual(look);
  });
});

describe("the hide and show edits", () => {
  test("hiding adds the name at the end of tallied.yml's list", () => {
    expect(hideEdits(["Go"], "Rust")).toEqual([{ path: ["languages", "hide", 1], value: "Rust" }]);
  });

  test("showing again takes off every place the name is listed, the last first, and leaves the rest", () => {
    expect(showEdits(["Go", "Rust", "Go"], "Go")).toEqual([
      { path: ["languages", "hide", 2] },
      { path: ["languages", "hide", 0] },
    ]);
    const twice = editDraft(draft(), [
      { path: ["languages", "hide", 0], value: "Go" },
      { path: ["languages", "hide", 1], value: "Rust" },
      { path: ["languages", "hide", 2], value: "Go" },
    ]);
    const shown = editDraft(twice, showEdits(draftShown(twice).languages?.hide ?? [], "Go"));
    expect(draftShown(shown).languages?.hide).toEqual(["Rust"]);
    expect(showEdits(["Go"], "Rust")).toEqual([]);
  });
});

describe("the marks", () => {
  const base = { top: 5, minShare: 0.01, hide: ["HTML"] };

  test("hidden shows less and shown again shows more, each by its name; none waits", () => {
    const marks = languageMarks(base, { ...base, hide: ["Shell"] });
    expect(marks).toEqual([
      {
        kind: "less",
        setting: "languages-hide",
        item: "Shell",
        text: "Hidden languages: Shell, kept off the cards and the dashboard",
      },
      {
        kind: "more",
        setting: "languages-hide",
        item: "HTML",
        text: "Hidden languages: HTML shown again on the cards and the dashboard",
      },
    ]);
  });

  test("Languages before Other is marked only where the cards then name more or fewer", () => {
    expect(languageMarks(base, { ...base, top: 8 })).toEqual([]);
    expect(languageMarks(base, { ...base, top: 3 })).toEqual([
      { kind: "less", setting: "languages-top", text: "Languages before Other: 3, the cards name 3" },
    ]);
    expect(languageMarks({ ...base, top: 3 }, { ...base, top: 6 })).toEqual([
      { kind: "more", setting: "languages-top", text: "Languages before Other: 6, the cards name 4" },
    ]);
  });

  test("the smallest share down names smaller languages, and up sends more to Other", () => {
    expect(languageMarks(base, { ...base, minShare: 0.005 })).toEqual([
      {
        kind: "more",
        setting: "languages-min-share",
        text: "Smallest share named: 1% to 0.5%, smaller languages may be named",
      },
    ]);
    expect(languageMarks(base, { ...base, minShare: 0.05 })[0]?.kind).toBe("less");
  });

  test("a language listed twice is one mark", () => {
    expect(languageMarks(base, { ...base, hide: ["HTML", "Go", "Go"] })).toHaveLength(1);
  });

  test("the draft's marks include them, and What strangers see marks the cards' and the dashboard's rows", () => {
    const file = languagesFile();
    const hidden = editDraft(draft(), [{ path: ["languages", "hide", 1], value: "Shell" }]);
    expect(marksOf(hidden, file.settings).map((mark) => [mark.kind, mark.setting])).toEqual([
      ["less", "languages-hide"],
    ]);
    const seen = strangers(file, hidden);
    const row = (what: string) => seen.rows.find((each) => each.what === what);
    expect(row("Languages named")).toMatchObject({
      output: "cards",
      now: "Up to 4, each at least 1%, 1 hidden",
      after: "Up to 4, each at least 1%, 2 hidden",
      marks: ["less"],
    });
    expect(row("Card studio's languages")?.marks).toEqual(["less"]);
    expect(row("Languages")).toMatchObject({ output: "data", now: "Every language, hidden ones too" });
  });

  test("signed out, What strangers see lists only the data file's languages row", () => {
    const seen = strangers(languagesFile(), undefined);
    expect(seen.rows.some((row) => row.what === "Languages named")).toBe(false);
    expect(seen.rows.find((row) => row.what === "Languages")?.after).toBeUndefined();
  });
});

describe("Review and save's changes", () => {
  test("each number from and to, and each hidden language added or taken off by its name", () => {
    const before = draftShown(draft());
    const after = draftShown(
      editDraft(draft(), [
        { path: ["languages", "top"], value: 4 },
        { path: ["languages", "minShare"], value: 0.02 },
        { path: ["languages", "hide", 0], value: "Shell" },
      ]),
    );
    expect(changesBetween(before, after)).toEqual([
      { name: "Languages before Other", from: "5", to: "4", setting: "languages-top" },
      { name: "Smallest share named", from: "1%", to: "2%", setting: "languages-min-share" },
      { name: "Hidden language", from: undefined, to: "Shell", setting: "languages-hide", item: "Shell" },
      { name: "Hidden language", from: "HTML", to: undefined, setting: "languages-hide", item: "HTML" },
    ]);
  });
});
