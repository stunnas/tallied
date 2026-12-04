// Shared by the card check's tests: a minimal card to put cases in, and assertions on what the check returns.

import { expect } from "bun:test";
import { STYLES, type TypeStyle } from "./card/theme.ts";
import { type CardCheck, type CheckOptions, checkCard } from "./check/check-card.ts";
import type { CardRule } from "./check/violations.ts";
import { width as measuredWidth, runs } from "./text/measure.ts";
import { loadShaper } from "./text/shape.ts";

export const SVG = 'xmlns="http://www.w3.org/2000/svg"';
export const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
export const FONT = "data:font/woff2;base64,d09GMgABAAAAAA==";
export const OPTIONS: CheckOptions = { embeddedFonts: [FONT] };

/** A card with `body` inside the root, and an element with id "t" for animations and references to point at. */
export function card(body: string, rootAttributes = ""): string {
  return `<svg ${SVG}${rootAttributes} viewBox="0 0 10 10"><rect id="t" width="10" height="10"/>${body}</svg>`;
}

export function rules(result: CardCheck): CardRule[] {
  return result.ok ? [] : result.violations.map((v) => v.rule);
}

export function expectRefused(svg: string, rule: CardRule, options: CheckOptions = OPTIONS) {
  const result = checkCard(svg, options);
  expect(result.ok).toBe(false);
  expect(rules(result)).toContain(rule);
}

export function expectPassed(svg: string, options: CheckOptions = OPTIONS): string {
  const result = checkCard(svg, options);
  expect(rules(result)).toEqual([]);
  if (!result.ok) throw new Error("unreachable");
  return result.svg;
}

/**
 * Each line of text a card draws (its parts joined), measured again from the card as written: with the faces it embeds, in the order its
 * style's font-family lists them, so a face left out of the card or a glyph left out of a subset shows up here. Also
 * says whether any character fell to the reader's own fonts.
 */
export async function drawnLines(svg: string) {
  const fonts = new Map<string, Uint8Array>();
  for (const [, name, data] of svg.matchAll(
    /@font-face\{font-family:"(f\d+)";src:url\("data:font\/ttf;base64,([^"]+)"\)/g,
  )) {
    fonts.set(name ?? "", Uint8Array.from(Buffer.from(data ?? "", "base64")));
  }
  const families = new Map<string, string[]>();
  for (const [, style, list] of svg.matchAll(/\.t-([a-z-]+)\{font-family:([^;]+);/g)) {
    families.set(
      style ?? "",
      [...(list ?? "").matchAll(/"(f\d+)"/g)].map((m) => m[1] ?? ""),
    );
  }
  const fromXml = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const lines: { style: TypeStyle; text: string; width: number; fallback: boolean }[] = [];
  for (const [, style, inner] of svg.matchAll(/<text class="t-([a-z-]+) [^"]*"[^>]*>(.*?)<\/text>/g)) {
    const text = (inner ?? "").replace(/<[^>]*>/g, "");
    if (!(style !== undefined && style in STYLES)) throw new Error(`a line has an unknown style: ${style}`);
    const lineStyle = style as TypeStyle;
    const shapers = await Promise.all(
      (families.get(lineStyle) ?? []).map((name) => loadShaper(fonts.get(name) ?? new Uint8Array())),
    );
    const metrics = STYLES[lineStyle];
    const drawn = fromXml(text);
    lines.push({
      style: lineStyle,
      text: drawn,
      width: measuredWidth(drawn, shapers, metrics.size, metrics.letterSpacing),
      fallback: runs(drawn, shapers).some((run) => run.face === undefined && run.text.trim() !== ""),
    });
    for (const shaper of shapers) shaper.dispose();
  }
  return lines;
}
