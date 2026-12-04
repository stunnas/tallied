// Renders a card: the frame every card shares, the layout a card supplies, its fonts and colors, and the card check.
//
// - The frame is the card's background and border (CARD's radius and border width, the border taking its contrast
//   role under prefers-contrast: more), a <title> and <desc> the card is labelled by, and the safe area inside
//   CARD.padding. Text is fitted to the safe area; a clipPath on it is only a backstop.
// - A layout gets the safe area's width and a context to fit text with, and returns its height and its tree, drawn
//   with the safe area's top-left corner at 0,0.
// - What's returned is the card check's output, never the markup as built: a card the check refuses throws.

import { type CardCheck, checkCard } from "../check/check-card.ts";
import { type Child, css, renderSvg } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { type CardText, prepareFonts } from "./fonts.ts";
import { CARD, type CardMode, type ColorRole, type Preset, STYLES, slug, type TypeStyle, themeCss } from "./theme.ts";

/** The two card widths, in px: narrow fits a phone, wide fills a README. */
export const CARD_WIDTHS = [410, 830] as const;
export type CardWidth = (typeof CARD_WIDTHS)[number];

export interface CardLook {
  readonly preset: Preset;
  readonly mode: CardMode;
  readonly width: CardWidth;
}

export interface LayoutContext {
  /** The safe area's width, in px. */
  readonly width: number;
  /** `text` in `style`, fitted to `maxWidth` px (the safe area's width by default). */
  fit(style: TypeStyle, text: string, maxWidth?: number): Fitted;
}

export interface Layout {
  /** The content's height, in px, inside the safe area. */
  readonly height: number;
  readonly tree: Child;
}

export interface CardSpec {
  readonly look: CardLook;
  /** What the card is, for its <title>: shown as a tooltip, and read first by screen readers. */
  readonly title: string;
  /** Everything the card says, in words, for its <desc> and the README's alt text. Never cut. */
  readonly description: string;
  /** Every text the layout may fit, each with its style, so the fonts can be prepared before layout. */
  readonly texts: readonly CardText[];
  layout(context: LayoutContext): Layout;
}

export interface RenderedCard {
  readonly svg: string;
  /** The alt text for an <img> of the card. */
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

export class CardRefused extends Error {
  readonly check: Extract<CardCheck, { ok: false }>;
  constructor(check: Extract<CardCheck, { ok: false }>) {
    super(`the card check refused the card: ${check.violations.map((v) => `${v.rule} (line ${v.line})`).join(", ")}`);
    this.check = check;
  }
}

/** A line of fitted text, its baseline at `y`. */
export function Line(props: {
  readonly style: TypeStyle;
  readonly fitted: Fitted;
  readonly x?: number;
  readonly y: number;
  readonly color?: ColorRole;
  readonly anchor?: "start" | "middle" | "end";
}): Child {
  if (props.fitted.text === "") return null;
  return (
    <text
      class={`t-${props.style} fill-${slug(props.color ?? "text.default")}`}
      x={props.x ?? 0}
      y={props.y}
      text-anchor={props.anchor === undefined || props.anchor === "start" ? undefined : props.anchor}
    >
      {props.fitted.text}
    </text>
  );
}

/** The baseline that centers a line of `style` in its line height, from the line box's top. */
export function baseline(style: TypeStyle, top = 0): number {
  const { size, lineHeight } = STYLES[style];
  // A face's ascent and descent aren't known here, so the baseline sits at 80% of the font size below the half-leading,
  // which centers cap height and x-height well enough for the faces Tallied ships.
  return top + (lineHeight - size) / 2 + size * 0.8;
}

export async function renderCard(spec: CardSpec, fontsDir: URL): Promise<RenderedCard> {
  const { look } = spec;
  const pad = CARD.padding;
  const inner = look.width - pad * 2;
  const fonts = await prepareFonts(look.preset, spec.texts, fontsDir);
  let layout: Layout;
  try {
    layout = spec.layout({ width: inner, fit: (style, text, maxWidth = inner) => fonts.fit(style, text, maxWidth) });
  } catch (error) {
    fonts.dispose();
    throw error;
  }
  const embedded = await fonts.embed();
  const height = Math.ceil(layout.height + pad * 2);
  const half = CARD.borderWidth / 2;
  const svg = renderSvg(
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={look.width}
      height={height}
      viewBox={`0 0 ${look.width} ${height}`}
      role="img"
      aria-labelledby="card-title card-desc"
    >
      <title id="card-title">{spec.title}</title>
      <desc id="card-desc">{spec.description}</desc>
      <style>{css(embedded.css + themeCss(look.preset, look.mode))}</style>
      <defs>
        <clipPath id="safe">
          <rect x={pad} y={pad} width={inner} height={layout.height} />
        </clipPath>
      </defs>
      <rect
        class="card-border fill-surface-card stroke-border-subtle"
        x={half}
        y={half}
        width={look.width - CARD.borderWidth}
        height={height - CARD.borderWidth}
        rx={CARD.radius}
        stroke-width={CARD.borderWidth}
      />
      <g clip-path="url(#safe)">
        <g transform={`translate(${pad} ${pad})`}>{layout.tree}</g>
      </g>
    </svg>,
  );
  const checked = checkCard(svg, { embeddedFonts: embedded.urls });
  if (!checked.ok) throw new CardRefused(checked);
  return { svg: checked.svg, alt: spec.description, width: look.width, height };
}
