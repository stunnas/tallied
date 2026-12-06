import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, FRAME_RADIUS, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { LANGUAGE_LOGOS } from "./language-logos.ts";
import { type ProfileFigures, type ProfileLook, profileCard } from "./profile.tsx";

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
  const cases = CARD_LAYOUTS.flatMap((layout) =>
    PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [layout, preset, width] as const)),
  );

  test.each(cases)(
    "%s layout, %s, %s: passes the card check, and every line fits, drawn in the faces it embeds",
    async (layout, preset, width) => {
      const card = await renderCard(profileCard(FIGURES, { layout, preset, mode: "auto", width }), FONTS);
      for (const line of await drawnLines(card.svg)) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
      }
    },
  );

  test.each(cases)(
    "%s layout, %s, %s, with contributions elsewhere: every line still fits",
    async (layout, preset, width) => {
      const card = await renderCard(
        profileCard({ ...FIGURES, elsewhere: 123_456 }, { layout, preset, mode: "auto", width }),
        FONTS,
      );
      for (const line of await drawnLines(card.svg)) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
      }
    },
  );

  test("says everything it shows in its <desc> and alt text", async () => {
    const card = await renderCard(
      profileCard(FIGURES, { layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    expect(card.alt).toBe(
      "@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).",
    );
    expect(card.svg).toContain(`<desc id="card-desc">${card.alt}</desc>`);
    expect(card.svg).toContain('<title id="card-title">Tallied profile card for @example</title>');
  });

  test("with trophies, the streak pill has no play-colored outline; without them, it has one", async () => {
    const outlines = async (figures: ProfileFigures) =>
      (
        await renderCard(
          profileCard(figures, { layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
          FONTS,
        )
      ).svg.match(/class="fill-accent-soft stroke-play"/g)?.length ?? 0;
    expect(await outlines(FIGURES)).toBe(0);
    expect(await outlines({ ...FIGURES, trophies: [] })).toBe(1);
  });

  test("names private repos only by count, and only when the count is published", async () => {
    const meta = async (repos: { public: number; private?: number }) =>
      (
        await renderCard(
          profileCard({ ...FIGURES, repos }, { layout: "signal", preset: "signal", mode: "dark", width: "wide" }),
          FONTS,
        )
      ).alt;
    expect(await meta({ public: 9 })).toContain("9 public repos (private work counted, not named).");
    expect(await meta({ public: 1, private: 0 })).toContain("1 repo, 0 of them private (counted, not named).");
  });

  test("one of each, in the singular", async () => {
    const one = { ...FIGURES, commits: 1, prsMerged: 1, reviews: 1, streak: 1, repos: { public: 1 } };
    const card = await renderCard(
      profileCard(one, { layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    expect(card.alt).toContain("past year: 1 commit (merge commits skipped), 1 PR merged, 1 review, 1-day streak");
    expect(card.alt).toContain("1 public repo (");
    expect(card.svg).toContain(">commit in the past year</text>");
  });

  test("a login too long for the header is cut, and kept whole in <desc>", async () => {
    const login = "an-unusually-long-github-login-name-here";
    const card = await renderCard(
      profileCard({ ...FIGURES, login }, { layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    // The login is its own isolated part of the header line, cut, between "@" and " · past year".
    expect(card.svg).toMatch(/>@<tspan unicode-bidi="plaintext">an-unusually-[^<]*…<\/tspan> · past year<\/text>/);
    expect(card.alt).toContain(`@${login}, past year`);
  });

  test("a year with no languages and no trophies still draws, an empty bar and no legend", async () => {
    const empty = { ...FIGURES, commits: 0, languages: [], trophies: [] };
    for (const width of CARD_WIDTHS) {
      const card = await renderCard(
        profileCard(empty, { layout: "signal", preset: "signal", mode: "dark", width }),
        FONTS,
      );
      expect(card.alt).toContain("Languages: no languages yet.");
      expect(card.svg).not.toContain("language-bar");
      expect(card.svg).not.toContain('class="t-figure');
    }
  });

  test("draws each trophy's icon, and has one for every trophy", async () => {
    const card = await renderCard(
      profileCard(FIGURES, { layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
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

  test("with no picked colors, Other takes the last chart color, however few languages come before it", async () => {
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

describe("the profile card's contributions elsewhere", () => {
  const withElsewhere = { ...FIGURES, elsewhere: 475 };

  test("Signal draws them as an outlined pill; Instrument and Ledger in the meta line; all say them in the alt text", async () => {
    const signal = await renderCard(
      profileCard(withElsewhere, { layout: "signal", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    const signalText = (await drawnLines(signal.svg)).map((l) => l.text);
    expect(signalText).toContain("475 elsewhere");
    // Outlined in the muted text color, not the streak's play color.
    expect(signal.svg).toMatch(
      /<rect[^>]*class="fill-accent-soft stroke-text-muted"[^>]*>(?:(?!<rect).)*475 elsewhere/s,
    );
    expect(signal.alt).toContain("475 contributions in private repos no source reads, counted by GitHub.");
    expect(signal.alt).not.toContain("475 elsewhere");
    for (const layout of ["instrument", "ledger"] as const) {
      const card = await renderCard(
        profileCard(withElsewhere, { layout, preset: "signal", mode: "auto", width: "wide" }),
        FONTS,
      );
      const text = (await drawnLines(card.svg)).map((l) => l.text).join(" ");
      expect(text).toContain("475 contributions elsewhere");
      expect(card.alt).toContain("475 contributions in private repos no source reads");
    }
    const plain = await renderCard(
      profileCard(FIGURES, { layout: "signal", preset: "signal", mode: "auto", width: "wide" }),
      FONTS,
    );
    expect(plain.alt).not.toContain("private repos no source reads");
  });
});

describe("the profile card's language colors", () => {
  test("carries each language's own color into the card's style, and paints its bar segment with it", async () => {
    const languages = [
      { name: "TypeScript", share: 0.6, color: "#3178c6" },
      { name: "Rust", share: 0.4, color: "#dea584" },
    ];
    const svg = (await renderCard(profileCard({ ...FIGURES, languages }, NARROW), FONTS)).svg;
    expect(svg).toContain(".fill-lang-1{fill:#3178c6}");
    expect(svg).toMatch(/\.fill-lang-2\{fill:#[0-9a-f]{6}\}/);
    expect(svg).toContain('<rect class="fill-lang-1" x="0"');
  });
});

describe("the language marks", () => {
  const logo = (name: string) => {
    const found = LANGUAGE_LOGOS[name];
    return found !== undefined && found.color !== "own" ? found.path : "missing";
  };
  const legendOf = async (names: readonly string[], look: ProfileLook = NARROW) =>
    (
      await renderCard(
        profileCard({ ...FIGURES, languages: names.map((name) => ({ name, share: 1 / names.length })) }, look),
        FONTS,
      )
    ).svg;

  test("a logo its owner lets cards tint is drawn in the language's color", async () => {
    const svg = await legendOf(["TypeScript", "JavaScript"]);
    expect(svg).toMatch(
      new RegExp(`<g class="fill-chart-1" transform="[^"]+"><path d="${exactly(logo("TypeScript"))}"/>`),
    );
    expect(svg).toMatch(
      new RegExp(`<g class="fill-chart-2" transform="[^"]+"><path d="${exactly(logo("JavaScript"))}"/>`),
    );
  });

  test("a black-or-white logo is drawn in those, with nothing under it", async () => {
    const svg = await legendOf(["TypeScript", "GraphQL"]);
    expect(svg).toMatch(
      new RegExp(`<g class="fill-mono-logo" transform="[^"]+"><path d="${exactly(logo("GraphQL"))}"/></g>`),
    );
    expect(svg).not.toMatch(/<g class="fill-chart-2" transform="[^"]+"><path/);
    // No bar of its color under it, as cards once drew: the old bar was the mark's width, 2 px tall.
    expect(svg).not.toMatch(/<rect class="fill-[a-z0-9-]+" y="[0-9.]+" width="12" height="2"/);
  });

  test("black-or-white means exactly black on light and white on dark, following the reader's scheme on auto", async () => {
    expect(await legendOf(["GraphQL"], { ...NARROW, mode: "light" })).toContain(".fill-mono-logo{fill:#000000}");
    expect(await legendOf(["GraphQL"])).toContain(".fill-mono-logo{fill:#ffffff}");
    const auto = await legendOf(["GraphQL"], { ...NARROW, mode: "auto" });
    expect(auto).toMatch(
      /\.fill-mono-logo\{fill:#000000\}.*@media \(prefers-color-scheme: dark\)\{[^@]*\.fill-mono-logo\{fill:#ffffff\}/,
    );
  });

  test("a logo whose owner forbids recolouring is drawn unchanged, its ids its own", async () => {
    const svg = await legendOf(["Python", "Ruby"], { ...NARROW, mode: "light" });
    // Python's gradients keep their colors, under ids no other part of the card uses.
    expect(svg).toContain('<linearGradient id="logo-python-');
    expect(svg).toMatch(/fill="url\(#logo-python-[^)]+\)"/);
    expect(svg).toContain('stop-color="#5a9fd4"');
    expect(svg).not.toMatch(/<g class="fill-chart-1" transform="[^"]+"><g fill=/);
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("a trademark symbol its owner requires follows the name, in the legend and the alt text", async () => {
    const card = await renderCard(
      profileCard(
        {
          ...FIGURES,
          languages: [
            { name: "Python", share: 0.5 },
            { name: "Jupyter Notebook", share: 0.3 },
            { name: "Ruby", share: 0.2 },
          ],
        },
        { ...NARROW, mode: "light" },
      ),
      FONTS,
    );
    expect(card.svg).toContain(">Python™ 50%</text>");
    // "Jupyter Notebook® 30%" is cut to fit a narrow cell: the name shortens and the share stays; the alt text has it whole.
    expect(card.svg).toMatch(/>Jupyter [^<]*… 30%<\/text>/);
    expect(card.svg).toContain(">Ruby 20%</text>");
    expect(card.alt).toContain("Languages: Python™ 50%, Jupyter Notebook® 30%, Ruby 20%.");
  });

  test("a logo in its own colors is drawn in both modes, however faint", async () => {
    const dots = /<circle cx="5" cy="12" r="2.5"\/>/g;
    // Erlang's logo is dark red and black, Go's light blue, Astro's mostly dark: each drawn on light and dark alike.
    for (const name of ["Erlang", "Go", "Astro"]) {
      for (const mode of ["light", "dark", "auto"] as const) {
        expect([name, mode, (await legendOf([name], { ...NARROW, mode })).match(dots)]).toEqual([name, mode, null]);
      }
    }
  });

  test("a language with no logo, and Other, keep the three-dot mark, whatever the name", async () => {
    const svg = await legendOf(["Pony", "COBOL", "Other", "constructor"]);
    expect(svg.match(/<circle cx="5" cy="12" r="2.5"\/>/g)).toHaveLength(4);
    expect(svg).not.toContain('fill-mono-logo"');
  });

  test("a logo whose licence asks for credit puts it in <metadata>, once, wherever it's drawn", async () => {
    const credit = LANGUAGE_LOGOS.Rust?.credit ?? "missing";
    const rust = await legendOf(["Rust", "TypeScript"]);
    expect(rust).toContain(`<metadata>${credit.replaceAll("&", "&amp;")}</metadata>`);
    expect(await legendOf(["TypeScript", "GraphQL"])).not.toContain("<metadata>");
    const both = await legendOf(["Rust", "HTML"]);
    expect(both.match(/<metadata>/g)).toHaveLength(1);
    expect(both).toContain(LANGUAGE_LOGOS.HTML?.credit ?? "missing");
    // One logo for two languages: its credit once.
    const godot = await legendOf(["GDScript", "Godot Resource"]);
    expect(godot.split(LANGUAGE_LOGOS.GDScript?.credit ?? "missing")).toHaveLength(2);
    // A logo in its own colors is drawn in every mode, so its credit travels in every mode.
    const solidity = LANGUAGE_LOGOS.Solidity?.credit ?? "missing";
    for (const mode of ["light", "dark", "auto"] as const) {
      expect(await legendOf(["Solidity"], { ...NARROW, mode })).toContain(solidity);
    }
    // The credit isn't part of what the card says.
    expect((await renderCard(profileCard({ ...FIGURES }, NARROW), FONTS)).alt).not.toContain("CC BY");
  });

  test("every logo passes the card check, at both widths, on auto cards, which draw each in every mode it's drawn in", async () => {
    const names = Object.keys(LANGUAGE_LOGOS);
    for (let i = 0; i < names.length; i += 4) {
      for (const width of ["narrow", "wide"] as const) {
        const look = { layout: "signal", preset: "signal", mode: "auto", width } as const;
        expect(await legendOf(names.slice(i, i + 4), look)).toContain("<svg");
      }
    }
  });

  test("every logo passes the card check as a one-color shape too: black or white on Monochrome, tinted when recolored", async () => {
    const names = Object.keys(LANGUAGE_LOGOS);
    const looks = [
      { ...NARROW, preset: "monochrome", mode: "auto" },
      { ...NARROW, mode: "auto", languageLogos: "recolor" },
    ] as const;
    for (let i = 0; i < names.length; i += 4) {
      for (const look of looks) expect(await legendOf(names.slice(i, i + 4), look)).toContain("<svg");
    }
  });

  test("on Monochrome, a logo its owner asks not be recolored is its one-color shape in black or white, credited", async () => {
    const java = LANGUAGE_LOGOS.Java;
    const solidity = LANGUAGE_LOGOS.Solidity;
    if (java?.color !== "own" || solidity?.color !== "own") throw new Error("Java and Solidity are own-color logos");
    const svg = await legendOf(["Java", "Solidity"], { ...NARROW, preset: "monochrome" });
    for (const [color] of java.colors) expect(svg).not.toContain(`fill="${color}"`);
    expect(svg.match(/<g class="fill-mono-logo" transform="translate\(0 [0-9.]+\) scale\([0-9.]+\)">/g)).toHaveLength(
      2,
    );
    expect(svg).toContain(".fill-mono-logo{fill:#ffffff}");
    expect(svg).toContain(solidity.credit ?? "a credit");
    // With the languages' own colors asked for, Monochrome draws them in their own colors again.
    const colored = await legendOf(["Java"], { ...NARROW, preset: "monochrome", languageColors: "language" });
    expect(colored).not.toContain('fill-mono-logo"');
    expect(colored).toContain(`fill="${java.colors[0]?.[0]}"`);
  });

  test("set to recolor, every logo is tinted in its language's color, whatever its owner allows", async () => {
    const svg = await legendOf(["Java", "GraphQL", "TypeScript"], { ...NARROW, languageLogos: "recolor" });
    // Java takes its logo's blue as its own color; GraphQL and TypeScript, with none here, chart colors.
    const tinted = svg.match(
      /<g class="fill-(?:lang|chart)-[0-9]" transform="translate\(0 [0-9.]+\) scale\([0-9.]+\)">/g,
    );
    expect(tinted).toHaveLength(3);
    expect(svg).toContain('<g class="fill-lang-1" transform=');
    expect(svg).not.toContain('class="fill-mono-logo"');
    const java = LANGUAGE_LOGOS.Java;
    for (const [color] of java?.color === "own" ? java.colors : []) expect(svg).not.toContain(`fill="${color}"`);
  });
});

/** A string as a regular expression matching it exactly. */
function exactly(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const NARROW = { layout: "signal", preset: "signal", mode: "dark", width: "narrow" } as const;
const CTX = { width: 362, fit: (_style: unknown, text: string) => ({ text, cut: false, width: text.length * 7 }) };

/** How many rows the legend has: the distinct y of its entries' translates. */
function legendRows(svg: string): number {
  const legend = [
    ...svg.matchAll(
      /<g transform="translate\([0-9.]+ ([0-9.]+)\)">(?=<g (?:class="(?:fill-chart-|fill-mono-logo|only-)|transform="translate\(0 [0-9.]+\) scale))/g,
    ),
  ];
  return new Set(legend.map((m) => m[1])).size;
}

describe("the profile card's layouts", () => {
  const look = (layout: (typeof CARD_LAYOUTS)[number], width: "narrow" | "wide" = "narrow") =>
    ({ ...NARROW, layout, width }) as const;

  test("every layout says the same things, so the alt text doesn't change with it", async () => {
    const alts = await Promise.all(
      CARD_LAYOUTS.map(async (layout) => (await renderCard(profileCard(FIGURES, look(layout)), FONTS)).alt),
    );
    expect(new Set(alts).size).toBe(1);
  });

  test("each layout's frame takes its own corner radius", async () => {
    expect(FRAME_RADIUS).toEqual({ signal: CARD.radius, instrument: 8, ledger: 4 });
    for (const layout of CARD_LAYOUTS) {
      const svg = (await renderCard(profileCard(FIGURES, look(layout)), FONTS)).svg;
      expect(svg).toMatch(new RegExp(`<rect class="card-border[^"]*"[^>]* rx="${FRAME_RADIUS[layout]}"`));
    }
  });

  test("a layout that isn't one throws, rather than drawing a default", () => {
    const bad = { ...NARROW, layout: "grid" } as unknown as ProfileLook;
    expect(() => profileCard(FIGURES, bad)).toThrow('"grid" isn\'t a card layout');
  });

  test("Instrument draws the four figures in large mono, two columns narrow and four wide, and no hero or pills", async () => {
    for (const [width, columns] of [
      ["narrow", 2],
      ["wide", 4],
    ] as const) {
      const card = await renderCard(profileCard(FIGURES, look("instrument", width)), FONTS);
      const values = (await drawnLines(card.svg)).filter((line) => line.style === "figure-large").map((l) => l.text);
      expect(values).toEqual(["1,284", "96", "141", "23 days"]);
      expect(card.svg).not.toContain(`class="t-hero-figure`);
      expect(card.svg).not.toContain(`class="fill-accent-soft`);
      const xs = [
        ...card.svg.matchAll(/<g transform="translate\(([0-9.]+) [0-9.]+\)"><text class="t-caption fill-text-muted"/g),
      ];
      expect(new Set(xs.map((m) => m[1])).size).toBe(columns);
    }
  });

  test("Ledger draws a ruled row per figure and per language, Other included, under a LANGUAGES label", async () => {
    const card = await renderCard(profileCard(FIGURES, look("ledger")), FONTS);
    const lines = await drawnLines(card.svg);
    expect(lines.filter((l) => l.style === "body").map((l) => l.text)).toEqual([
      "Commits",
      "PRs merged",
      "Reviews",
      "Current streak",
      "TypeScript",
      "Rust",
      "Go",
      "Python™",
      "Other",
    ]);
    expect(lines.filter((l) => l.style === "label-mono").map((l) => l.text)).toEqual([
      "tallied",
      "LANGUAGES",
      "TROPHIES",
    ]);
    // Nine rows, each over a hairline rule, and the header's heavier rule in the text color.
    expect(card.svg.match(/<rect class="fill-border-subtle" y="[0-9.]+" width="362" height="1"\/>/g)).toHaveLength(9);
    expect(card.svg).toMatch(/<rect class="fill-text-default" y="[0-9.]+" width="362" height="2"\/>/);
    expect(card.svg).not.toContain("language-bar");
  });

  test("wide Ledger sets the figures and the languages side by side, with no LANGUAGES label", async () => {
    const card = await renderCard(profileCard({ ...FIGURES, trophies: [] }, look("ledger", "wide")), FONTS);
    const lines = await drawnLines(card.svg);
    expect(lines.filter((l) => l.style === "label-mono").map((l) => l.text)).toEqual(["tallied"]);
    expect(card.svg.match(/width="375" height="1"\/>/g)).toHaveLength(9);
  });

  test("with no languages and no trophies, Instrument keeps an empty bar and Ledger leaves the sections out", async () => {
    const empty = { ...FIGURES, languages: [], trophies: [] };
    for (const [width, inner] of [
      ["narrow", 362],
      ["wide", 782],
    ] as const) {
      const instrument = await renderCard(profileCard(empty, look("instrument", width)), FONTS);
      expect(instrument.alt).toContain("Languages: no languages yet.");
      // An empty bar is an outline, so it can't be taken for a full one.
      expect(instrument.svg).toContain(
        `<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5" width="${inner - 1}" height="7"`,
      );
      expect(instrument.svg).not.toContain('class="t-figure ');
      const ledger = await renderCard(profileCard(empty, look("ledger", width)), FONTS);
      expect(ledger.alt).toContain("Languages: no languages yet.");
      expect(ledger.svg).not.toContain("LANGUAGES");
      expect(ledger.svg).not.toContain("TROPHIES");
      // Only the four figures' rows, each across the whole width: wide has no empty languages column.
      const rules = [
        ...ledger.svg.matchAll(/<rect class="fill-border-subtle" y="[0-9.]+" width="([0-9.]+)" height="1"\/>/g),
      ];
      expect(rules.map((m) => m[1])).toEqual(Array(4).fill(String(inner)));
    }
  });

  test("a legend cut to fit keeps the share and shortens the name", async () => {
    const languages = [
      { name: "Jupyter Notebook", share: 0.4 },
      { name: "Objective-C++", share: 0.35 },
      { name: "TypeScript", share: 0.25 },
    ];
    for (const layout of ["signal", "instrument"] as const) {
      for (const width of CARD_WIDTHS) {
        const card = await renderCard(
          profileCard({ ...FIGURES, languages }, { ...look(layout, width), mode: "light" }),
          FONTS,
        );
        const legend = (await drawnLines(card.svg)).filter((l) => l.style === "figure").map((l) => l.text);
        expect(legend).toHaveLength(3);
        for (const [i, share] of ["40%", "35%", "25%"].entries()) expect(legend[i]).toEndWith(` ${share}`);
        if (width === "narrow") expect(legend[0]).toMatch(/^Jupyter [^ ]*… 40%$/);
      }
    }
  });

  test("a Ledger row cut to fit keeps its figure and shortens its label", async () => {
    const languages = [
      { name: "x".repeat(80), share: 0.6 },
      { name: "TypeScript", share: 0.4 },
    ];
    const card = await renderCard(profileCard({ ...FIGURES, languages }, look("ledger")), FONTS);
    const lines = await drawnLines(card.svg);
    const labels = lines.filter((l) => l.style === "body").map((l) => l.text);
    expect(labels[4]).toEndWith("…");
    expect(labels[5]).toBe("TypeScript");
    expect(lines.filter((l) => l.style === "figure").map((l) => l.text)).toContain("60%");
  });

  test("wide Instrument fits each sample language's name and share whole", async () => {
    const card = await renderCard(profileCard(FIGURES, look("instrument", "wide")), FONTS);
    const legend = (await drawnLines(card.svg)).filter((l) => l.style === "figure").map((l) => l.text);
    expect(legend).toEqual(["TypeScript 46%", "Rust 21%", "Go 12%", "Python™ 9%", "Other 12%"]);
  });

  test("one of each reads in the singular in the figures' labels", async () => {
    const one = { ...FIGURES, commits: 1, prsMerged: 1, reviews: 1, streak: 1 };
    const lines = await drawnLines((await renderCard(profileCard(one, look("ledger")), FONTS)).svg);
    expect(
      lines
        .filter((l) => l.style === "body")
        .map((l) => l.text)
        .slice(0, 4),
    ).toEqual(["Commit", "PR merged", "Review", "Current streak"]);
    expect(lines.some((l) => l.text === "1 day")).toBe(true);
  });
});
