/** @jsxImportSource @tallied/render-cards */
import { describe, expect, test } from "bun:test";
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
const drawn = (mode: "light" | "dark" | "auto") => renderSvg(<g>{mark(language, 20, mode)}</g>);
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
});
