import { describe, expect, test } from "bun:test";
import type { Mark } from "./settings-marks.ts";
import { reviewItems } from "./settings-review-items.ts";
import type { Change } from "./settings-summary.ts";

const others: Change = {
  name: "Count repos you don't own",
  from: "Counted",
  to: "Not counted",
  setting: "countReposYouDontOwn",
};
const zone: Change = { name: "Time zone", from: "UTC", to: "Europe/Berlin" };
const removed: Change = { name: "Excluded path", from: "docs/**", to: undefined, setting: "exclude", path: "docs/**" };
const added: Change = {
  name: "Excluded path",
  from: undefined,
  to: "vendor/**",
  setting: "exclude",
  path: "vendor/**",
};
const marks: Mark[] = [
  { kind: "less", setting: "countReposYouDontOwn", text: "Count repos you don't own turned off" },
  { kind: "more", setting: "exclude", path: "docs/**", text: "Excluded paths: docs/** taken off" },
  { kind: "less", setting: "exclude", path: "vendor/**", text: "Excluded paths: vendor/** added" },
];

describe("reviewItems", () => {
  test("gives each change its own setting's marks, and an excluded path only its own path's", () => {
    const { items, count, kinds } = reviewItems([others, zone, removed, added], marks);
    expect(items.map((item) => item.kinds)).toEqual([["less"], [], ["more"], ["less"]]);
    expect(count).toBe(4);
    expect(kinds).toEqual(["more", "less"]);
  });

  test("lists each change that waits for approval after the rest, and counts it", () => {
    const waits: Mark = { kind: "waits", setting: "show-count", text: "Publish how many private repos: turned on" };
    const { items, count, kinds } = reviewItems([zone], [waits]);
    expect(items).toEqual([
      { change: zone, kinds: [], projects: [] },
      { alone: "Publish how many private repos: turned on", kinds: ["waits"] },
    ]);
    expect(count).toBe(2);
    expect(kinds).toEqual(["waits"]);
  });

  test("counts at least one change, for a draft that changes nothing Settings shows", () => {
    expect(reviewItems([], [])).toEqual({ items: [], count: 1, kinds: [] });
  });

  test("a waiting change on a setting the list shows is marked on its row, not listed again", () => {
    const count: Change = {
      name: "Publish how many private repos",
      from: "Not published",
      to: "Published",
      setting: "show-count",
    };
    const waits: Mark = { kind: "waits", setting: "show-count", text: "Publish how many private repos: turned on" };
    expect(reviewItems([count], [waits])).toEqual({
      items: [{ change: count, kinds: ["waits"], projects: [] }],
      count: 1,
      kinds: ["waits"],
    });
  });

  test("the rows' level change lists each project's own mark beneath it, which one chip would merge", () => {
    const level: Change = { name: "Private projects show", from: "Lines", to: "Everything", setting: "anonymous-show" };
    const raised: Mark = {
      kind: "waits",
      setting: "anonymous-show",
      text: "Private project 2: raised from Lines to Everything",
    };
    const lowered: Mark = {
      kind: "less",
      setting: "anonymous-show",
      text: "Private project 5: Everything to Counts, lowered",
    };
    const { items, count } = reviewItems([level], [raised, lowered]);
    expect(items).toEqual([{ change: level, kinds: ["waits", "less"], projects: [raised, lowered] }]);
    // Each project is listed under the change, not as a change of its own.
    expect(count).toBe(1);
  });

  test("a private project the draft drops gets a row of its own, with its Shows less", () => {
    const dropped: Mark = { kind: "less", setting: "anonymous-row", text: "Private project 3: no longer shown" };
    expect(reviewItems([], [dropped])).toEqual({
      items: [{ alone: "Private project 3: no longer shown", kinds: ["less"] }],
      count: 1,
      kinds: ["less"],
    });
  });

  test("an owner's or named repo's change gets only that one's marks", () => {
    const owner = (login: string): Change => ({
      name: "Owner shown by name",
      from: undefined,
      to: login,
      setting: "named-owner",
      item: login,
    });
    const ownerMarks: Mark[] = [
      { kind: "waits", setting: "named-owner", item: "octo-org", text: "Owners shown by name, owner 2: a new owner" },
    ];
    const { items } = reviewItems([owner("octo-org"), owner("acme")], ownerMarks);
    expect(items.map((item) => item.kinds)).toEqual([["waits"], []]);
  });

  test("an anonymous row's change gets only that row's marks; the rows' level lists each project's beneath it", () => {
    const newRow: Mark = { kind: "waits", setting: "anonymous-row", number: 4, text: "Private project 4: a new row" };
    const gone: Mark = {
      kind: "less",
      setting: "anonymous-row",
      number: 2,
      text: "Private project 2: no longer shown",
    };
    const lowered: Mark = { kind: "less", setting: "anonymous-show", number: 1, text: "Private project 1: lowered" };
    const four: Change = {
      name: "Private project 4",
      from: undefined,
      to: "Counts",
      setting: "anonymous-row",
      number: 4,
    };
    const level: Change = {
      name: "Private projects show",
      from: "Everything",
      to: "Counts",
      setting: "anonymous-show",
    };
    const { items } = reviewItems([four, level], [newRow, gone, lowered]);
    expect(items).toEqual([
      { change: four, kinds: ["waits"], projects: [] },
      { change: level, kinds: ["less"], projects: [lowered] },
      // Row 2's removal has no change of its own here, so it's listed by its words.
      { alone: "Private project 2: no longer shown", kinds: ["less"] },
    ]);
    // A row's own level: its mark on its line, no list of projects.
    const own: Change = {
      name: "Private project 1's level",
      from: "Everything",
      to: "Counts",
      setting: "anonymous-show",
      number: 1,
    };
    expect(reviewItems([own], [lowered]).items).toEqual([{ change: own, kinds: ["less"], projects: [] }]);
  });
});
