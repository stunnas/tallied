import { describe, expect, test } from "bun:test";
import { publish } from "./publish.ts";
import { collected, config, ID } from "./publish-test-data.ts";
import { type ApprovedSettings, describeChange, narrowToApproved, wideningChanges } from "./widening.ts";

const OWNER = "acme";

/** The settings a run publishes for a config: what the next run reads back as its baseline. */
function approvedFor(extra: Record<string, unknown> = {}): ApprovedSettings {
  return publish(collected([], []), config(extra)).settings;
}

const BASE = {
  named: { repos: [ID.named], owners: [OWNER] },
  private: { anonymousRows: [{ id: ID.anon, number: 1, show: "counts" }] },
};
const approved = approvedFor(BASE);

describe("wideningChanges: each change that shows more", () => {
  test("the approved config itself has none", () => {
    expect(wideningChanges(config(BASE), approved)).toEqual([]);
  });

  test("a new source", () => {
    const cfg = config({
      ...BASE,
      sources: [
        { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
        { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" },
      ],
    });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "source", path: "/sources/1" }]);
  });

  test("a new named repo", () => {
    const cfg = config({ ...BASE, named: { repos: [ID.named, ID.p1], owners: [OWNER] } });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "named-repo", path: "/named/repos/1" }]);
  });

  test("a new named owner, compared without case", () => {
    const cfg = config({ ...BASE, named: { repos: [ID.named], owners: ["ACME", "octo-org"] } });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "named-owner", path: "/named/owners/1" }]);
  });

  test("a new anonymous row", () => {
    const rows = [...BASE.private.anonymousRows, { id: ID.p2, number: 2, show: "lines" }];
    const cfg = config({ ...BASE, private: { anonymousRows: rows } });
    expect(wideningChanges(cfg, approved)).toEqual([
      { kind: "anonymous-row", path: "/private/anonymousRows/1", show: "lines" },
    ]);
  });

  test.each([
    ["lines", true],
    ["everything", true],
    ["counts", false],
  ] as const)("a row's show set to %s: widening %p", (show, widens) => {
    const cfg = config({ ...BASE, private: { anonymousRows: [{ id: ID.anon, number: 1, show }] } });
    expect(wideningChanges(cfg, approved)).toEqual(
      widens ? [{ kind: "anonymous-show", path: "/private/anonymousRows/0", from: "counts", to: show }] : [],
    );
  });

  test("raising the default show level raises rows that don't set their own", () => {
    const cfg = config({
      ...BASE,
      private: { anonymousShow: "everything", anonymousRows: [{ id: ID.anon, number: 1 }] },
    });
    expect(wideningChanges(cfg, approved)).toEqual([
      { kind: "anonymous-show", path: "/private/anonymousRows/0", from: "counts", to: "everything" },
    ]);
  });

  test("showCount turned on", () => {
    const cfg = config({ ...BASE, private: { ...BASE.private, showCount: true } });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "show-count", path: "/private/showCount" }]);
  });

  test("firstReviewTimes turned on, which is held back until approved", () => {
    const cfg = config({ ...BASE, firstReviewTimes: true });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "first-review-times", path: "/firstReviewTimes" }]);
    expect(narrowToApproved(cfg, approved).firstReviewTimes).toBe(false);
    expect(narrowToApproved(cfg, { ...approved, firstReviewTimes: true }).firstReviewTimes).toBe(true);
    expect(wideningChanges(cfg, { ...approved, firstReviewTimes: true })).toEqual([]);
  });
});

describe("the Split card's first publish", () => {
  test("waits until a baseline records it, then never waits again", () => {
    const before = { ...approved, splitCard: false };
    expect(wideningChanges(config(BASE), before)).toEqual([{ kind: "split-card", path: "/cards" }]);
    expect(narrowToApproved(config(BASE), before).splitCard).toBe(false);
    expect(wideningChanges(config(BASE), approved)).toEqual([]);
    expect(narrowToApproved(config(BASE), approved).splitCard).toBe(true);
  });

  test("an approved run records it in the settings it publishes, and the summary names it by the cards section", () => {
    expect(approved.splitCard).toBe(true);
    expect(publish(collected([], []), narrowToApproved(config(BASE), undefined)).settings.splitCard).toBe(false);
    expect(describeChange({ kind: "split-card", path: "/cards" })).toBe(
      "/cards: the Split card, your public against your private work, published for the first time",
    );
  });
});

describe("turning contributions elsewhere on", () => {
  test("waits until a baseline records it, named by the sources section, then never waits again", () => {
    const before = { ...approved, contributionsElsewhere: false };
    expect(wideningChanges(config(BASE), before)).toEqual([{ kind: "contributions-elsewhere", path: "/sources" }]);
    expect(narrowToApproved(config(BASE), before).contributionsElsewhere).toBe(false);
    expect(narrowToApproved(config(BASE), approved).contributionsElsewhere).toBe(true);
    expect(describeChange({ kind: "contributions-elsewhere", path: "/sources" })).toBe(
      "/sources: contributions elsewhere turned on, daily counts of your work in private repos no source reads",
    );
  });
});

describe("a source is approved by its label, kind and secret together", () => {
  test("an approved label pointed at another secret is a new source, and is held back", () => {
    const cfg = config({ ...BASE, sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_2" }] });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "source", path: "/sources/0" }]);
    expect(narrowToApproved(cfg, approved).sources).toEqual([]);
  });

  test("a source whose secret was approved under another label is new too", () => {
    const cfg = config({
      ...BASE,
      sources: [{ label: "s2", kind: "github", secret: "TALLIED_SOURCE_1" }],
      groups: [{ label: "Studio", sources: ["s2"] }],
    });
    expect(wideningChanges(cfg, approved)).toEqual([{ kind: "source", path: "/sources/0" }]);
  });
});

describe("wideningChanges: changes that aren't gated (some can still show more; see the header)", () => {
  test.each([
    ["removing a named repo", { ...BASE, named: { repos: [], owners: [OWNER] } }],
    ["removing an anonymous row", { ...BASE, private: { anonymousRows: [] } }],
    [
      "renumbering an anonymous row",
      { ...BASE, private: { anonymousRows: [{ id: ID.anon, number: 9, show: "counts" }] } },
    ],
    ["regrouping", { ...BASE, groups: [{ label: "Everything", sources: ["s1"] }] }],
    ["counting repos you don't own", { ...BASE, countReposYouDontOwn: true }],
    [
      "a group's repos by owner/name",
      { ...BASE, groups: [{ label: "All", sources: ["s1"], repos: ["octo-cat/tool"] }] },
    ],
    ["a time zone", { ...BASE, timezone: "Europe/Berlin" }],
  ])("%s isn't widening", (_name, extra) => {
    expect(wideningChanges(config(extra), approved)).toEqual([]);
  });
});

describe("with no baseline, nothing counts as approved", () => {
  test("every source, named entry, row and the count are waiting", () => {
    const cfg = config({ ...BASE, private: { ...BASE.private, showCount: true } });
    expect(wideningChanges(cfg, undefined).map((c) => c.kind)).toEqual([
      "source",
      "named-repo",
      "named-owner",
      "anonymous-row",
      "show-count",
      "split-card",
      "contributions-elsewhere",
    ]);
  });

  test("narrowed, it collects nothing and shows nothing", () => {
    const narrowed = narrowToApproved(config({ ...BASE, private: { ...BASE.private, showCount: true } }), undefined);
    expect(narrowed.sources).toEqual([]);
    expect(narrowed.groups.every((g) => g.sources.length === 0)).toBe(true);
    expect(narrowed.named).toEqual({ repos: [], owners: [] });
    expect(narrowed.private.anonymousRows).toEqual([]);
    expect(narrowed.private.showCount).toBe(false);
  });
});

describe("narrowToApproved", () => {
  test("holds back every widening change, keeping what was approved", () => {
    const cfg = config({
      sources: [
        { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
        { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" },
      ],
      groups: [{ label: "Studio", sources: ["s1", "s2"] }],
      named: { repos: [ID.named, ID.p1], owners: [OWNER, "octo-org"] },
      private: {
        showCount: true,
        anonymousRows: [
          { id: ID.anon, number: 1, show: "everything" },
          { id: ID.p2, number: 2, show: "lines" },
        ],
      },
    });
    const narrowed = narrowToApproved(cfg, approved);
    expect(narrowed.sources.map((s) => s.label)).toEqual(["s1"]);
    expect(narrowed.groups[0]?.sources).toEqual(["s1"]);
    expect(narrowed.named).toEqual({ repos: [ID.named], owners: [OWNER] });
    expect(narrowed.private.anonymousRows).toEqual([{ id: ID.anon, number: 1, show: "counts" }]);
    expect(narrowed.private.showCount).toBe(false);
    expect(wideningChanges(narrowed, approved)).toEqual([]);
  });

  test("the baseline can't add: what it lists beyond the config stays out", () => {
    const wide = approvedFor({
      named: { repos: [ID.named, ID.p1], owners: [OWNER, "octo-org"] },
      private: { showCount: true, anonymousRows: [{ id: ID.p2, number: 4, show: "everything" }] },
    });
    const narrowed = narrowToApproved(config(), wide);
    expect(narrowed.named).toEqual({ repos: [], owners: [] });
    expect(narrowed.private.anonymousRows).toEqual([]);
    expect(narrowed.private.showCount).toBe(false);
  });

  test("a row lowered below what was approved keeps its lower level", () => {
    const wide = approvedFor({ ...BASE, private: { anonymousRows: [{ id: ID.anon, number: 1, show: "everything" }] } });
    const narrowed = narrowToApproved(config(BASE), wide);
    expect(narrowed.private.anonymousRows).toEqual([{ id: ID.anon, number: 1, show: "counts" }]);
  });

  test("what the run publishes as settings is what was approved, so the next baseline stays narrow", () => {
    const cfg = config({ ...BASE, named: { repos: [ID.named, ID.p1], owners: [OWNER] } });
    const file = publish(collected([], []), narrowToApproved(cfg, approved));
    expect(file.settings.namedRepos).toEqual([ID.named]);
  });
});

describe("describeChange", () => {
  test("names each change by its place in tallied.yml, never by an ID or login", () => {
    const cfg = config({
      sources: [
        { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
        { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" },
      ],
      named: { repos: [ID.named, ID.p1], owners: [OWNER, "octo-org"] },
      firstReviewTimes: true,
      private: {
        showCount: true,
        anonymousRows: [
          { id: ID.anon, number: 1, show: "everything" },
          { id: ID.p2, number: 2, show: "lines" },
        ],
      },
    });
    const lines = wideningChanges(cfg, approved).map(describeChange);
    expect(lines).toEqual([
      "/sources/1: a new source",
      "/named/repos/1: a new named repo",
      "/named/owners/1: a new named owner",
      "/private/anonymousRows/0: an anonymous row raised from counts to everything",
      "/private/anonymousRows/1: a new anonymous row, showing lines",
      "/private/showCount: the private-repo count turned on",
      "/firstReviewTimes: first-review times, a collaborator's timing, turned on",
    ]);
    const text = lines.join("\n");
    for (const secret of [ID.p1, ID.p2, ID.anon, "octo-org"]) expect(text).not.toContain(secret);
  });
});
