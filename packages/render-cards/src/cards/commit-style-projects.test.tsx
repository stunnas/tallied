import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { below, type CommitStyleFigures, commitStyleCard } from "./commit-style.tsx";
import { type ProjectsFigures, projectsCard } from "./projects.tsx";

const FONTS = new URL("../../fonts/", import.meta.url);

const STYLE: CommitStyleFigures = {
  commits: 1284,
  typicalSize: { from: 10, to: 49 },
  types: [
    { type: "feat", share: 0.34 },
    { type: "fix", share: 0.27 },
    { type: "refactor", share: 0.14 },
    { type: "ci", share: 0.11 },
  ],
  other: 0.14,
  conventionalShare: 0.84,
  subjectLength: { from: 30, to: 49 },
  smallShare: 0.61,
  smallLines: 50,
};

const PROJECTS: ProjectsFigures = {
  reposActive: 12,
  active: 9,
  quiet: 3,
  quietAfterDays: 180,
  stars: 1210,
  followers: 214,
  releases: 14,
  testShare: 0.31,
  top: [
    { name: "example/tallied", stars: 1234, releases: 6 },
    { name: "example/ferrule", stars: 264, releases: 1 },
    { name: "example/dotfiles", stars: 1, releases: 0 },
  ],
  repos: { public: 9, private: 3 },
};

const look = (layout: CardLook["layout"], width: CardLook["width"] = "narrow"): CardLook => ({
  layout,
  preset: "signal",
  mode: "dark",
  width,
});

const cases = CARD_LAYOUTS.flatMap((layout) =>
  PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [layout, preset, width] as const)),
);

const textsOf = async (svg: string) => (await drawnLines(svg)).map((l) => l.text);

describe.each([
  ["commit style", (l: CardLook) => commitStyleCard(STYLE, l)],
  ["projects", (l: CardLook) => projectsCard(PROJECTS, l)],
] as const)("the %s card", (_, make) => {
  test.each(cases)(
    "%s layout, %s, %s: passes the card check, and every line fits uncut",
    async (layout, preset, width) => {
      const card = await renderCard(make({ layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
        expect([line.text, line.text.endsWith("…")]).toEqual([line.text, false]);
      }
    },
  );

  test("says the same in every layout and width, and throws for a layout that isn't one", async () => {
    const alts = await Promise.all(
      CARD_LAYOUTS.flatMap((layout) =>
        CARD_WIDTHS.map(async (width) => (await renderCard(make(look(layout, width)), FONTS)).alt),
      ),
    );
    expect(new Set(alts).size).toBe(1);
    expect(() => make({ ...look("signal"), layout: "grid" } as unknown as CardLook)).toThrow(
      '"grid" isn\'t a card layout',
    );
  });
});

describe("the commit style card", () => {
  test("says the size, the types, the messages and the small commits in its alt text", async () => {
    const { alt } = await renderCard(commitStyleCard(STYLE, look("signal")), FONTS);
    expect(alt).toBe(
      "Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.",
    );
  });

  test("a range shows as its upper end, the last as its start with a plus, none as a dash", () => {
    expect(below({ from: 10, to: 49 })).toBe("< 50");
    expect(below({ from: 1000, to: 5000 })).toBe("< 5,001");
    expect(below({ from: 5001, to: undefined })).toBe("5,001+");
    expect(below(undefined)).toBe("—");
  });

  test("the bar has a segment per type in the chart colors, Other last, and a legend to match", async () => {
    const { svg } = await renderCard(commitStyleCard(STYLE, look("signal")), FONTS);
    const paints = [...svg.matchAll(/<rect class="fill-(chart-[1-5])" x="[0-9.]+" width="[0-9.]+" height="8"/g)].map(
      (m) => m[1],
    );
    expect(paints).toEqual(["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]);
    const lines = await textsOf(svg);
    for (const entry of ["Feat 34%", "Fix 27%", "Refactor 14%", "CI 11%", "Other 14%"]) expect(lines).toContain(entry);
    expect(lines).toContain("< 50");
    expect(lines).toContain("lines in a typical commit (median)");
  });

  test("no Other entry when every commit has a shown type, in the legend or the alt text", async () => {
    const all = { ...STYLE, types: [{ type: "feat" as const, share: 1 }], other: 0 };
    const card = await renderCard(commitStyleCard(all, look("signal")), FONTS);
    const lines = await textsOf(card.svg);
    expect(lines).toContain("Feat 100%");
    expect(lines.some((l) => l.startsWith("Other"))).toBe(false);
    expect(card.alt).toContain("Types: Feat 100%. Conventional");
  });

  test("every commit untyped is all Other, in the legend and the alt text alike", async () => {
    const untyped = { ...STYLE, types: [], other: 1, conventionalShare: 0 };
    const card = await renderCard(commitStyleCard(untyped, look("signal")), FONTS);
    expect(await textsOf(card.svg)).toContain("Other 100%");
    expect(card.alt).toContain("Types: Other 100%. Conventional messages: 0%;");
  });

  test("a year with no commits draws an empty bar with no legend, dashes, and says so", async () => {
    const empty: CommitStyleFigures = {
      commits: 0,
      typicalSize: undefined,
      types: [],
      other: 0,
      conventionalShare: 0,
      subjectLength: undefined,
      smallShare: undefined,
      smallLines: 50,
    };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(commitStyleCard(empty, look(layout)), FONTS);
      expect(card.svg).toMatch(/<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5"/);
      expect(card.svg).not.toMatch(/<rect class="fill-chart-[1-5]"/);
      expect(card.alt).toBe("Commit style, past year: no commits in the past year, merges skipped.");
      expect((await textsOf(card.svg)).some((l) => l.startsWith("Other"))).toBe(false);
    }
    const lines = await textsOf((await renderCard(commitStyleCard(empty, look("signal")), FONTS)).svg);
    expect(lines).toContain("no commits in the past year");
  });

  test("where lines aren't shown, the size and small commits are dashes and say so", async () => {
    const hidden = { ...STYLE, typicalSize: undefined, smallShare: undefined };
    const card = await renderCard(commitStyleCard(hidden, look("signal")), FONTS);
    expect(await textsOf(card.svg)).toContain("lines not shown");
    expect(card.alt).toContain("merges skipped; commit sizes not shown. Types:");
    expect(card.alt).toContain("; small commits not shown.");
  });
});

describe("the projects card", () => {
  test("says the repos, their state, the reach and the top repos in its alt text", async () => {
    const { alt } = await renderCard(projectsCard(PROJECTS, look("signal")), FONTS);
    expect(alt).toBe(
      "Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tallied, 1,234 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 1 star, no releases. Across 12 repos, 3 private, counted, not named.",
    );
  });

  test("lists the top repos only when wide, with their stars and releases right-aligned", async () => {
    for (const layout of CARD_LAYOUTS) {
      const narrow = await textsOf((await renderCard(projectsCard(PROJECTS, look(layout)), FONTS)).svg);
      expect([layout, narrow.includes("example/tallied")]).toEqual([layout, false]);
    }
    for (const layout of CARD_LAYOUTS) {
      const { svg } = await renderCard(projectsCard(PROJECTS, look(layout, "wide")), FONTS);
      const lines = await textsOf(svg);
      for (const t of ["example/tallied", "1.2k stars", "6 releases", "1 release", "1 star", "No releases"]) {
        expect([layout, lines.includes(t)]).toEqual([layout, true]);
      }
      expect(svg).toContain('text-anchor="end"');
      expect([layout, lines.includes("REPOS")]).toEqual([layout, layout === "ledger"]);
    }
  });

  test("a long repo name is cut to fit, its stars and releases still shown whole, in every layout", async () => {
    const long = `example/${"a-very-long-repository-name".repeat(4)}`;
    const figures = { ...PROJECTS, top: [{ name: long, stars: 1234, releases: 12 }, ...PROJECTS.top.slice(1)] };
    for (const layout of CARD_LAYOUTS) {
      const lines = await drawnLines((await renderCard(projectsCard(figures, look(layout, "wide")), FONTS)).svg);
      const name = lines.find((l) => l.text.startsWith("example/a-very"));
      expect([layout, name?.text.endsWith("…")]).toEqual([layout, true]);
      expect([layout, (name?.width ?? Infinity) < CARD.widths.wide - CARD.padding * 2 - 100]).toEqual([layout, true]);
      const texts = lines.map((l) => l.text);
      expect([layout, texts.includes("1.2k stars"), texts.includes("12 releases")]).toEqual([layout, true, true]);
    }
  });

  test("the bar is active filled then quiet outlined, each its share, with a legend to match", async () => {
    const { svg } = await renderCard(projectsCard(PROJECTS, look("signal")), FONTS);
    const room = CARD.widths.narrow - CARD.padding * 2 - 2;
    const active = [...svg.matchAll(/<rect class="fill-accent" x="0" width="([0-9.]+)" height="8"/g)];
    expect(active).toHaveLength(1);
    expect(Number(active[0]?.[1])).toBeCloseTo((room * 9) / 12, 1);
    // Quiet is outlined, square where it meets Active and round at the bar's end; its swatch is outlined too.
    expect(svg).toContain('<path class="stroke-text-muted" fill="none" stroke-width="1" d="M');
    expect(svg).toMatch(
      /<rect class="stroke-text-muted" fill="none" stroke-width="1" x="0.5" y="[0-9.]+" width="7" height="7"\/>/,
    );
    const lines = await textsOf(svg);
    expect(lines).toContain("Active 9");
    expect(lines).toContain("Quiet 3");
  });

  test("an empty year draws an empty bar, no repo list, and dashes for what isn't there", async () => {
    const empty: ProjectsFigures = {
      reposActive: 0,
      active: 0,
      quiet: 0,
      quietAfterDays: 180,
      stars: 0,
      followers: undefined,
      releases: 0,
      testShare: undefined,
      top: [],
      repos: { public: 0 },
    };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(projectsCard(empty, look(layout, "wide")), FONTS);
      expect(card.svg).toMatch(/<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5"/);
      const lines = await textsOf(card.svg);
      expect(lines).not.toContain("REPOS");
      expect(card.alt).toContain("followers not shown");
      expect(card.alt).toContain("test share, by lines changed, not shown. No public repos to list.");
    }
  });
});
