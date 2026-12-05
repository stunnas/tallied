/** @jsxImportSource @tallied/render-cards */
import { describe, expect, test } from "bun:test";
import { themeCss } from "../../card/theme.ts";
import { renderSvg } from "../../jsx/render.ts";
import type { LanguageLogo } from "../language-logos.ts";
import { logoCredits, mark, type ShownLanguage } from "./languages.tsx";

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
};
const language: ShownLanguage = {
  name: "Test",
  percent: "100%",
  text: "Test 100%",
  share: 1,
  paint: "lang-1",
  square: false,
  logo: LIGHT_ONLY,
};
const drawn = (mode: "light" | "dark" | "auto", shown: ShownLanguage = language) =>
  renderSvg(<g>{mark(shown, 20, mode)}</g>);
const dots = /<circle cx="5" cy="12" r="2.5"\/>/;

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
