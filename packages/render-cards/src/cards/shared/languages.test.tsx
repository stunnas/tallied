/** @jsxImportSource @tallied/render-cards */
import { describe, expect, test } from "bun:test";
import { themeCss } from "../../card/theme.ts";
import { renderSvg } from "../../jsx/render.ts";
import type { LanguageLogo } from "../language-logos.ts";
import { LANGUAGE_LOGOS } from "../language-logos.ts";
import { logoCredits, logoDrawing, mark, type ShownLanguage, shownLanguages } from "./languages.tsx";

// A logo in its own colors kept to light cards, as a manifest `only: light` would keep it (no logo sets one now), with
// a credit to carry while it's drawn.
const LIGHT_ONLY: LanguageLogo = {
  brand: "Test",
  color: "own",
  size: 24,
  onLight: true,
  onDark: false,
  colors: [["#123456", 1]],
  art: [["path", { d: "M0 0h24v24H0z", fill: "#123456" }, []]],
  credit: "Test logo, credited.",
  shapeCredit: "Test logo, in one color, recoloured.",
  shape: { size: 24, nodes: [["path", { d: "M0 0h24v24H0z" }, []]] },
};
const language: ShownLanguage = {
  name: "Test",
  percent: "100%",
  text: "Test 100%",
  share: 1,
  paint: "lang-1",
  square: false,
  logo: LIGHT_ONLY,
  drawing: "own",
};
const drawn = (mode: "light" | "dark" | "auto", shown: ShownLanguage = language) =>
  renderSvg(<g>{mark(shown, 20, mode)}</g>);
const dots = /<circle cx="5" cy="12" r="2.5"\/>/;

describe("how a logo is drawn", () => {
  const look = { layout: "signal", width: "narrow", mode: "auto" } as const;
  const own = LANGUAGE_LOGOS.Java;
  const mono = LANGUAGE_LOGOS.GraphQL;
  const tinted = LANGUAGE_LOGOS.TypeScript;
  if (own === undefined || mono === undefined || tinted === undefined) throw new Error("missing a logo");
  const drawings = (extra: object) =>
    [own, mono, tinted].map((logo) => logoDrawing(logo, { ...look, preset: "signal", ...extra }));

  test("as its owner allows: in its own colors, black or white, or tinted", () => {
    expect(drawings({})).toEqual(["own", "mono", "tint"]);
  });

  test("in black or white for one kept in its own colors, on a card that takes the preset's colors", () => {
    expect(drawings({ preset: "monochrome" })).toEqual(["mono", "mono", "tint"]);
    expect(drawings({ preset: "high-contrast" })).toEqual(["mono", "mono", "tint"]);
    expect(drawings({ languageColors: "preset" })).toEqual(["mono", "mono", "tint"]);
    expect(drawings({ preset: "monochrome", languageColors: "language" })).toEqual(["own", "mono", "tint"]);
  });

  test("tinted, every one, when the look recolors them", () => {
    expect(drawings({ languageLogos: "recolor" })).toEqual(["tint", "tint", "tint"]);
    expect(drawings({ preset: "monochrome", languageLogos: "recolor" })).toEqual(["tint", "tint", "tint"]);
  });

  test("not at all, where a licence forbids the recoloring asked: the three-dot mark is drawn instead", () => {
    const robot = LANGUAGE_LOGOS.RobotFramework;
    if (robot === undefined) throw new Error("no Robot Framework logo");
    expect(logoDrawing(robot, { ...look, preset: "signal" })).toBe("own");
    expect(logoDrawing(robot, { ...look, preset: "monochrome" })).toBe("none");
    expect(logoDrawing(robot, { ...look, preset: "signal", languageLogos: "recolor" })).toBe("none");
    expect(logoDrawing(robot, { ...look, preset: "signal" }, true)).toBe("none");
  });

  test("tinted when tallied.yml picks its language's color, so the legend shows the pick", () => {
    const picked = [own, mono, tinted].map((logo) => logoDrawing(logo, { ...look, preset: "monochrome" }, true));
    expect(picked).toEqual(["tint", "tint", "tint"]);
  });

  test("as its one-color shape, scaled from its own grid, when not in its own colors", () => {
    const java = { ...language, logo: own, drawing: "mono" as const };
    const svg = drawn("dark", java);
    const size = own.color === "own" ? own.shape.size : 0;
    // A 12 px mark centred in a 20 px line, scaled from the shape's own grid.
    expect(svg).toContain(`<g class="fill-mono-logo" transform="translate(0 4) scale(${12 / size})">`);
    expect(svg).not.toMatch(dots);
    // One kept to one mode is drawn in both as its shape, with its one-color version's credit.
    const lightOnly = { ...language, logo: LIGHT_ONLY, drawing: "mono" as const };
    expect(drawn("dark", lightOnly)).toContain('<g class="fill-mono-logo" transform=');
    expect(drawn("dark", lightOnly)).not.toMatch(dots);
    expect(logoCredits([lightOnly], "dark")).toEqual(["Test logo, in one color, recoloured."]);
    expect(logoCredits([language], "light")).toEqual(["Test logo, credited."]);
  });
});

describe("a logo kept to one mode", () => {
  test("is drawn in that mode, three dots in the other, and both on auto, each under its scheme", () => {
    expect(drawn("light")).toContain('fill="#123456"');
    expect(drawn("light")).not.toMatch(dots);
    expect(drawn("dark")).toMatch(dots);
    expect(drawn("dark")).not.toContain('fill="#123456"');
    const auto = drawn("auto");
    expect(auto).toMatch(/<g class="only-light"><g transform="[^"]+"><path [^>]*fill="#123456"/);
    expect(auto).toMatch(/<g class="only-dark"><g class="fill-lang-1"[^>]*><circle cx="5"/);
  });

  test("carries its credit only where it's drawn: on light and auto, not on dark", () => {
    expect(logoCredits([language], "light")).toEqual(["Test logo, credited."]);
    expect(logoCredits([language], "auto")).toEqual(["Test logo, credited."]);
    expect(logoCredits([language], "dark")).toEqual([]);
  });

  test("kept to dark instead, it's the other way round", () => {
    const dark = { ...language, logo: { ...LIGHT_ONLY, onLight: false, onDark: true } };
    expect(drawn("dark", dark)).toContain('fill="#123456"');
    expect(drawn("light", dark)).toMatch(dots);
    expect(drawn("light", dark)).not.toContain('fill="#123456"');
    const auto = drawn("auto", dark);
    expect(auto).toMatch(/<g class="only-dark"><g transform="[^"]+"><path [^>]*fill="#123456"/);
    expect(auto).toMatch(/<g class="only-light"><g class="fill-lang-1"[^>]*><circle cx="5"/);
  });

  test("an auto card's style shows each twin only under its scheme", () => {
    expect(themeCss("signal", "auto")).toContain(
      ".only-dark{display:none}@media (prefers-color-scheme: dark){.only-light{display:none}.only-dark{display:inline}}",
    );
    expect(themeCss("signal", "light")).not.toContain("only-");
  });
});

describe("the logos' licences", () => {
  // The Action's bundle, Apache-2.0, holds every logo, so none may be used under the GPL (fish's and GNU Emacs's are
  // left out for this; those languages keep the three-dot mark).
  test("no logo is used under the GPL", () => {
    for (const [name, logo] of Object.entries(LANGUAGE_LOGOS)) {
      const credits = [logo.credit ?? "", "shapeCredit" in logo ? (logo.shapeCredit ?? "") : ""].join(" ");
      expect([name, /\bGPL\b|General Public License/.test(credits)]).toEqual([name, false]);
    }
    expect(Object.hasOwn(LANGUAGE_LOGOS, "fish")).toBe(false);
    expect(Object.hasOwn(LANGUAGE_LOGOS, "Emacs Lisp")).toBe(false);
  });
});

describe("shownLanguages' logos", () => {
  const look = { layout: "signal", preset: "signal", width: "narrow", mode: "auto" } as const;
  const rust = [{ name: "Rust", share: 1 }];
  const logoOf = (logos?: Readonly<Record<string, LanguageLogo>>) =>
    shownLanguages(rust, logos === undefined ? look : { ...look, logos }).languages[0]?.logo;

  test("come from every logo Tallied ships when the look gives none, as a run draws", () => {
    expect(logoOf()).toBe(LANGUAGE_LOGOS.Rust);
  });

  test("come only from the look's table when it gives one, as the Card studio draws", () => {
    const rustLogo = LANGUAGE_LOGOS.Rust;
    if (rustLogo === undefined) throw new Error("Tallied ships no Rust logo");
    expect(logoOf({ Rust: rustLogo })).toBe(rustLogo);
    expect(logoOf({})).toBeUndefined();
  });
});
