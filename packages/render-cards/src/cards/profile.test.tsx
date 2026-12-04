import { describe, expect, test } from "bun:test";
import { CARD_WIDTHS, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type ProfileFigures, profileCard } from "./profile.tsx";

const FONTS = new URL("../../fonts/", import.meta.url);

const FIGURES: ProfileFigures = {
  login: "example",
  commits: 1284,
  prsMerged: 96,
  reviews: 141,
  streak: 23,
  languages: [
    { name: "TypeScript", share: 0.46 },
    { name: "Rust", share: 0.21 },
    { name: "Go", share: 0.12 },
    { name: "Python", share: 0.09 },
    { name: "Other", share: 0.12 },
  ],
  trophies: [
    { id: "night-owl", name: "Night Owl" },
    { id: "every-day-of-the-week", name: "Every Day of the Week" },
    { id: "full-tally", name: "Full Tally" },
  ],
  repos: { public: 9, private: 3 },
};

describe("the profile card", () => {
  const cases = PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [preset, width] as const));

  test.each(cases)(
    "%s, %s: passes the card check, and every line fits, drawn in the faces it embeds",
    async (preset, width) => {
      const card = await renderCard(profileCard(FIGURES, { preset, mode: "auto", width }), FONTS);
      for (const line of await drawnLines(card.svg)) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
      }
    },
  );

  test("says everything it shows in its <desc> and alt text", async () => {
    const card = await renderCard(profileCard(FIGURES, { preset: "signal", mode: "dark", width: "narrow" }), FONTS);
    expect(card.alt).toBe(
      "@example, past year: 1,284 commits, 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).",
    );
    expect(card.svg).toContain(`<desc id="card-desc">${card.alt}</desc>`);
    expect(card.svg).toContain('<title id="card-title">Tallied profile card for @example</title>');
  });

  test("with trophies, the streak pill has no play-colored outline; without them, it has one", async () => {
    const outlines = async (figures: ProfileFigures) =>
      (await renderCard(profileCard(figures, { preset: "signal", mode: "dark", width: "narrow" }), FONTS)).svg.match(
        /class="fill-accent-soft stroke-play"/g,
      )?.length ?? 0;
    expect(await outlines(FIGURES)).toBe(0);
    expect(await outlines({ ...FIGURES, trophies: [] })).toBe(1);
  });

  test("names private repos only by count, and only when the count is published", async () => {
    const meta = async (repos: ProfileFigures["repos"]) =>
      (await renderCard(profileCard({ ...FIGURES, repos }, { preset: "signal", mode: "dark", width: "wide" }), FONTS))
        .alt;
    expect(await meta({ public: 9 })).toContain("9 public repos (private work counted, not named).");
    expect(await meta({ public: 1, private: 0 })).toContain("1 repo, 0 of them private (counted, not named).");
  });

  test("one of each, in the singular", async () => {
    const one = { ...FIGURES, commits: 1, prsMerged: 1, reviews: 1, streak: 1, repos: { public: 1 } };
    const card = await renderCard(profileCard(one, { preset: "signal", mode: "dark", width: "narrow" }), FONTS);
    expect(card.alt).toContain("past year: 1 commit, 1 PR merged, 1 review, 1-day streak");
    expect(card.alt).toContain("1 public repo (");
    expect(card.svg).toContain(">commit in the past year</text>");
  });

  test("a login too long for the header is cut, and kept whole in <desc>", async () => {
    const login = "an-unusually-long-github-login-name-here";
    const card = await renderCard(
      profileCard({ ...FIGURES, login }, { preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    // The login is its own isolated part of the header line, cut, between "@" and " · past year".
    expect(card.svg).toMatch(/>@<tspan unicode-bidi="plaintext">an-unusually-[^<]*…<\/tspan> · past year<\/text>/);
    expect(card.alt).toContain(`@${login}, past year`);
  });

  test("a year with no languages and no trophies still draws, an empty bar and no legend", async () => {
    const empty = { ...FIGURES, commits: 0, languages: [], trophies: [] };
    for (const width of CARD_WIDTHS) {
      const card = await renderCard(profileCard(empty, { preset: "signal", mode: "dark", width }), FONTS);
      expect(card.alt).toContain("Languages: no languages yet.");
      expect(card.svg).not.toContain("language-bar");
      expect(card.svg).not.toContain('class="t-figure');
    }
  });

  test("draws each trophy's icon, and has one for every trophy", async () => {
    const card = await renderCard(profileCard(FIGURES, { preset: "signal", mode: "dark", width: "narrow" }), FONTS);
    // Night Owl's moon.
    expect(card.svg).toContain('d="M20 14.5A8 8 0 1 1 9.5 4a6.2 6.2 0 0 0 10.5 10.5z"');
    expect(() =>
      profileCard({ ...FIGURES, trophies: [{ id: "constructor", name: "Not one" }] }, NARROW).layout(CTX),
    ).toThrow('no icon for the trophy "constructor"');
  });

  test("wide puts the hero in its own column, left of the pills, bar and legend; narrow stacks them", async () => {
    const wide = await renderCard(profileCard(FIGURES, { ...NARROW, width: "wide" }), FONTS);
    const narrow = await renderCard(profileCard(FIGURES, NARROW), FONTS);
    // The right column starts after the 260 px hero column and a space.6 gap.
    expect(wide.svg).toMatch(
      /<g transform="translate\(284 [^"]*\)"><g transform="translate\(0 0\)"><g transform="translate\(0 0\)"><rect class="fill-accent-soft"/,
    );
    expect(narrow.svg).not.toContain("translate(284 ");
    // Narrow, five languages take three rows of two; wide, two rows of three.
    expect(legendRows(narrow.svg)).toBe(3);
    expect(legendRows(wide.svg)).toBe(2);
  });

  test("pills and badges wrap to a new row when the next doesn't fit", async () => {
    const big = {
      ...FIGURES,
      prsMerged: 123_456_789,
      reviews: 987_654_321,
      streak: 3650,
      trophies: [
        { id: "every-day-of-the-week", name: "Every Day of the Week" },
        { id: "second-pair-of-eyes", name: "Second Pair of Eyes" },
        { id: "well-reviewed", name: "Well Reviewed" },
      ],
    };
    const card = await renderCard(profileCard(big, NARROW), FONTS);
    // Every pill and badge ends inside the safe area, and each row wrapped: some sit below the first.
    const inner = CARD.widths.narrow - CARD.padding * 2;
    for (const kind of [
      /<rect class="fill-accent-soft[^"]*" width="([0-9.]+)"/,
      /<rect class="stroke-border-subtle" fill="none" x="0.5" y="0.5" width="([0-9.]+)"/,
    ]) {
      const boxes = [
        ...card.svg.matchAll(new RegExp(`<g transform="translate\\(([0-9.]+) ([0-9.]+)\\)">${kind.source}`, "g")),
      ];
      expect(boxes.length).toBe(3);
      for (const [, x, , width] of boxes) expect(Number(x) + Number(width)).toBeLessThanOrEqual(inner + 1);
      expect(boxes.some(([, , y]) => Number(y) > 0)).toBe(true);
    }
    for (const line of await drawnLines(card.svg))
      expect(line.width <= CARD.widths.narrow - CARD.padding * 2).toBe(true);
  });

  test("Other always takes the last chart color, however few languages come before it", async () => {
    const languages = [
      { name: "TypeScript", share: 0.6 },
      { name: "Other", share: 0.4 },
    ];
    const card = await renderCard(profileCard({ ...FIGURES, languages }, NARROW), FONTS);
    const colors = [...card.svg.matchAll(/<g class="fill-(chart-[0-9])"/g)].map((m) => m[1]);
    expect(colors).toEqual(["chart-1", "chart-5"]);
    expect(card.svg).toMatch(/<rect class="fill-chart-5" x="[0-9.]+"/);
  });

  test("the wide hero stays in its column, however large the count", async () => {
    const card = await renderCard(
      profileCard({ ...FIGURES, commits: 1_234_567_890 }, { ...NARROW, width: "wide" }),
      FONTS,
    );
    const hero = (await drawnLines(card.svg)).find((line) => line.style === "hero-figure");
    expect(hero?.width).toBeLessThanOrEqual(260);
  });

  test("a language under half a percent shows as <1%, and one with no share isn't drawn", async () => {
    const languages = [
      { name: "TypeScript", share: 0.996 },
      { name: "Rust", share: 0.004 },
      { name: "Go", share: 0 },
    ];
    const card = await renderCard(profileCard({ ...FIGURES, languages }, NARROW), FONTS);
    expect(card.alt).toContain("Languages: TypeScript 100%, Rust <1%.");
  });
});

const NARROW = { preset: "signal", mode: "dark", width: "narrow" } as const;
const CTX = { width: 362, fit: (_style: unknown, text: string) => ({ text, cut: false, width: text.length * 7 }) };

/** How many rows the legend has: the distinct y of its entries' translates. */
function legendRows(svg: string): number {
  const legend = [...svg.matchAll(/<g transform="translate\([0-9.]+ ([0-9.]+)\)"><g class="fill-chart-/g)];
  return new Set(legend.map((m) => m[1])).size;
}
