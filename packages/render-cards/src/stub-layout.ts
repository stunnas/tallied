// A throwaway layout whose only job is to run the injection test through the real escaping module and the real card
// check. The card renderer replaces it, and must pass the same layout cases (crafted names and user CSS) unchanged.

import { type CardCheck, type CheckOptions, checkCard, checkUserCss } from "./check/check-card.ts";
import { SVG_NS } from "./check/xml.ts";
import { escapeAttribute, escapeText } from "./escape.ts";

export interface StubCardInput {
  /** Outside text, such as a repo name. */
  readonly title: string;
  readonly rows: readonly { readonly label: string; readonly value: string }[];
  /** A user's own CSS, added after the layout's own. */
  readonly css?: string;
}

const WIDTH = 300;

// Animates on load, and not at all for viewers who ask for reduced motion.
const BASE_CSS = `
.title { font-family: sans-serif; font-size: 14px; font-weight: 600; fill: #1f2328; animation: rise 0.4s ease-out both }
.row { font-family: sans-serif; font-size: 12px; fill: #59636e }
@keyframes rise { from { opacity: 0 } to { opacity: 1 } }
@media (prefers-reduced-motion: reduce) { .title { animation: none } }
`;

/** The layout as written, before the check. Only the check's output may ship. */
export function renderStubLayout(input: StubCardInput): string {
  const height = 48 + input.rows.length * 20;
  const rows = input.rows
    .map(
      (row, k) =>
        `<text class="row" x="16" y="${56 + k * 20}">${escapeText(row.label)}` +
        `<tspan x="${WIDTH - 16}" text-anchor="end">${escapeText(row.value)}</tspan></text>`,
    )
    .join("\n");
  return [
    `<svg xmlns="${SVG_NS}" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escapeAttribute(input.title)}">`,
    `<title>${escapeText(input.title)}</title>`,
    `<style>${escapeText(BASE_CSS + (input.css ?? ""))}</style>`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f8fa"/><stop offset="1" stop-color="#eaeef2"/></linearGradient></defs>`,
    `<rect width="${WIDTH}" height="${height}" rx="8" fill="url(#bg)"/>`,
    `<text class="title" x="16" y="28">${escapeText(input.title)}</text>`,
    rows,
    "</svg>",
  ].join("\n");
}

/** The user's CSS checked on its own, then the layout checked whole: what a run would ship, or what stops it. */
export function renderStubCard(input: StubCardInput, options: CheckOptions = {}): CardCheck {
  const userCss = checkUserCss(input.css ?? "");
  if (userCss.length > 0) return { ok: false, violations: userCss };
  return checkCard(renderStubLayout(input), options);
}
