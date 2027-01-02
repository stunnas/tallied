import { describe, expect, test } from "bun:test";
import type { Shown } from "./settings-draft.ts";
import { changesBetween } from "./settings-summary.ts";

const base: Shown = {
  editable: true,
  sources: [{ label: "s1", secret: "TALLIED_SOURCE_1" }],
  timezone: undefined,
  scheduleHour: "default",
  countReposYouDontOwn: true,
  coAuthoredLines: "none",
  exclude: ["docs/**"],
  showCount: false,
  anonymousShow: "everything",
  anonymousRows: [],
  retiredNumbers: [],
  namedOwners: [],
  namedRepos: [],
  firstReviewTimes: false,
  languages: { top: 5, minShare: 0.01, hide: [] },
  groups: undefined,
  cards: {
    layout: "signal",
    preset: "signal",
    mode: "auto",
    languageColors: undefined,
    languageMarks: "logo",
    languageLogos: "respect",
    languageColorOverrides: {},
    trophies: [],
  },
};

describe("changesBetween", () => {
  test("nothing changed: nothing listed", () => {
    expect(changesBetween(base, { ...base })).toEqual([]);
  });

  test("each setting in Settings' own words, in the order Settings lists them", () => {
    const after: Shown = {
      ...base,
      sources: [{ label: "Personal", secret: "TALLIED_SOURCE_1" }],
      countReposYouDontOwn: false,
      coAuthoredLines: "split",
      timezone: "Europe/Berlin",
      scheduleHour: 22,
    };
    expect(changesBetween(base, after)).toEqual([
      { name: "Source 1's label", from: "s1", to: "Personal" },
      { name: "Count repos you don't own", from: "Counted", to: "Not counted", setting: "countReposYouDontOwn" },
      { name: "Lines in shared commits", from: "None", to: "Split" },
      { name: "Time zone", from: "Not set (UTC)", to: "Europe/Berlin" },
      { name: "Publishes from", from: "06:00 (default)", to: "22:00" },
    ]);
  });

  test("excluded paths added and removed, one change each", () => {
    expect(changesBetween(base, { ...base, exclude: ["dist/**"] })).toEqual([
      { name: "Excluded path", from: undefined, to: "dist/**", setting: "exclude", path: "dist/**" },
      { name: "Excluded path", from: "docs/**", to: undefined, setting: "exclude", path: "docs/**" },
    ]);
  });

  test("a source added or taken away names the side it's on", () => {
    const two: Shown = { ...base, sources: [...base.sources, { label: "s2", secret: "TALLIED_SOURCE_2" }] };
    expect(changesBetween(base, two)).toEqual([
      { name: "Source 2's label", from: undefined, to: "s2" },
      { name: "Source 2's secret", from: undefined, to: "TALLIED_SOURCE_2" },
    ]);
    expect(changesBetween(two, base).map((change) => [change.from, change.to])).toEqual([
      ["s2", undefined],
      ["TALLIED_SOURCE_2", undefined],
    ]);
  });

  test("a value going back to unset, and published settings that don't carry one, in Settings' words", () => {
    const set: Shown = { ...base, timezone: "Europe/Berlin", scheduleHour: 22 };
    expect(changesBetween(set, base)).toEqual([
      { name: "Time zone", from: "Europe/Berlin", to: "Not set (UTC)" },
      { name: "Publishes from", from: "22:00", to: "06:00 (default)" },
    ]);
    expect(changesBetween({ ...base, countReposYouDontOwn: undefined, coAuthoredLines: undefined }, base)).toEqual([
      { name: "Count repos you don't own", from: undefined, to: "Counted", setting: "countReposYouDontOwn" },
      { name: "Lines in shared commits", from: undefined, to: "None" },
    ]);
  });

  test("a path added again, or one of two copies removed, is a change", () => {
    const twice: Shown = { ...base, exclude: ["docs/**", "docs/**"] };
    expect(changesBetween(base, twice)).toEqual([
      { name: "Excluded path", from: undefined, to: "docs/**", setting: "exclude", path: "docs/**" },
    ]);
    expect(changesBetween(twice, base)).toEqual([
      { name: "Excluded path", from: "docs/**", to: undefined, setting: "exclude", path: "docs/**" },
    ]);
  });

  test("the same paths in another order are one change, the list before and after", () => {
    expect(changesBetween({ ...base, exclude: ["a", "b"] }, { ...base, exclude: ["b", "a"] })).toEqual([
      { name: "Excluded paths", from: "a, b", to: "b, a" },
    ]);
    // Compared path by path, not as the text it's shown as, which a path with ", " in it could make the same.
    expect(changesBetween({ ...base, exclude: ["x, x", "x"] }, { ...base, exclude: ["x", "x, x"] })).toHaveLength(1);
  });

  test("a source's secret changing on its own", () => {
    const renamed: Shown = { ...base, sources: [{ label: "s1", secret: "TALLIED_SOURCE_9" }] };
    expect(changesBetween(base, renamed)).toEqual([
      { name: "Source 1's secret", from: "TALLIED_SOURCE_1", to: "TALLIED_SOURCE_9" },
    ]);
  });

  test("names the privacy settings, each with the setting its mark is on", () => {
    expect(changesBetween(base, { ...base, showCount: true, anonymousShow: "counts" })).toEqual([
      { name: "Publish how many private repos", from: "Not published", to: "Published", setting: "show-count" },
      { name: "Private projects show", from: "Everything", to: "Counts", setting: "anonymous-show" },
    ]);
  });

  test("owners by login, named repos by place and never their ID, and first-review times, each with its mark's key", () => {
    const before: Shown = { ...base, namedOwners: ["acme"], namedRepos: ["R_kgDOnamed1"] };
    const after: Shown = {
      ...base,
      namedOwners: ["Octo-Org"],
      namedRepos: ["R_kgDOnamed1", "R_kgDOnamed2"],
      firstReviewTimes: true,
    };
    const changes = changesBetween(before, after);
    expect(changes).toEqual([
      { name: "Owner shown by name", from: undefined, to: "Octo-Org", setting: "named-owner", item: "octo-org" },
      { name: "Owner shown by name", from: "acme", to: undefined, setting: "named-owner", item: "acme" },
      {
        name: "Private repo shown by name",
        from: undefined,
        to: "Repo 2 by its ID",
        setting: "named-repo",
        item: "R_kgDOnamed2",
      },
      { name: "Publish first-review times", from: "Not published", to: "Published", setting: "first-review-times" },
    ]);
    // Only the mark's key carries the ID; the words Review and save shows don't.
    expect(JSON.stringify(changes.map(({ name, from, to }) => [name, from, to]))).not.toContain("R_kgDO");
    // A named repo taken off, by its place as it was.
    expect(changesBetween(after, before).filter((change) => change.setting === "named-repo")).toEqual([
      {
        name: "Private repo shown by name",
        from: "Repo 2 by its ID",
        to: undefined,
        setting: "named-repo",
        item: "R_kgDOnamed2",
      },
    ]);
    // An owner's case alone isn't a change.
    expect(changesBetween(before, { ...before, namedOwners: ["ACME"] })).toEqual([]);
  });

  test("each anonymous row by its number, never its ID: added, removed, given a level, and the numbers retired", () => {
    const row = (number: number, level: "default" | "counts", id = `R_kgDOrow00${number}`) =>
      ({ number, id, level, show: level === "default" ? "everything" : level }) as const;
    const before: Shown = { ...base, anonymousRows: [row(1, "default"), row(2, "default")], retiredNumbers: [] };
    const after: Shown = { ...base, anonymousRows: [row(1, "counts"), row(3, "default")], retiredNumbers: [2] };
    const changes = changesBetween(before, after);
    expect(changes).toEqual([
      {
        name: "Private project 1's level",
        from: "Default (Everything)",
        to: "Counts",
        setting: "anonymous-show",
        number: 1,
      },
      { name: "Private project 3", from: undefined, to: "Default (Everything)", setting: "anonymous-row", number: 3 },
      { name: "Private project 2", from: "Default (Everything)", to: undefined, setting: "anonymous-row", number: 2 },
      { name: "Retired numbers", from: "None", to: "2" },
    ]);
    expect(JSON.stringify(changes)).not.toContain("R_kgDO");
  });
});
