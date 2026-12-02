// Shared by the card check's tests: a minimal card to put cases in, and assertions on what the check returns.

import { expect } from "bun:test";
import { type CardCheck, type CheckOptions, checkCard } from "./check/check-card.ts";
import type { CardRule } from "./check/violations.ts";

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
