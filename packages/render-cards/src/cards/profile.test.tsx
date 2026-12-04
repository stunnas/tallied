import { describe, expect, test } from "bun:test";
import { CARD_WIDTHS, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { type ProfileFigures, profileCard } from "./profile.tsx";
import { TROPHY_ICONS } from "./trophy-icons.ts";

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
      "@example, past year: 1,284 commits, 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos · 3 private, counted not named.",
    );
    expect(card.svg).toContain(`<desc id="card-desc">${card.alt}</desc>`);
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
    expect(await meta({ public: 9 })).toContain("9 public repos · private work counted, not named.");
    expect(await meta({ public: 1, private: 0 })).toContain("1 repo · 0 private, counted not named.");
  });

  test("one of each, in the singular", async () => {
    const one = { ...FIGURES, prsMerged: 1, reviews: 1, streak: 1, repos: { public: 1 } };
    const card = await renderCard(profileCard(one, { preset: "signal", mode: "dark", width: "narrow" }), FONTS);
    expect(card.alt).toContain("1 PR merged, 1 review, 1-day streak");
    expect(card.alt).toContain("1 public repo ·");
  });

  test("a login too long for the header is cut, and kept whole in <desc>", async () => {
    const login = "an-unusually-long-github-login-name-here";
    const card = await renderCard(
      profileCard({ ...FIGURES, login }, { preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    expect(card.svg).toMatch(/>@an-unusually-[^<]*…<\/text>/);
    expect(card.alt).toContain(`@${login}, past year`);
  });

  test("a year with no languages and no trophies still draws, an empty bar and no legend", async () => {
    const empty = { ...FIGURES, commits: 0, languages: [], trophies: [] };
    const card = await renderCard(profileCard(empty, { preset: "signal", mode: "dark", width: "wide" }), FONTS);
    expect(card.alt).toContain("Languages: no languages yet.");
    expect(card.svg).not.toContain("language-bar");
  });

  test("draws each trophy's icon, and has one for every trophy", async () => {
    const card = await renderCard(profileCard(FIGURES, { preset: "signal", mode: "dark", width: "narrow" }), FONTS);
    // Night Owl's moon.
    expect(card.svg).toContain('d="M20 14.5A8 8 0 1 1 9.5 4a6.2 6.2 0 0 0 10.5 10.5z"');
    expect(Object.keys(TROPHY_ICONS)).toHaveLength(37);
  });
});
