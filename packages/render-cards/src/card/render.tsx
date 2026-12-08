/** @jsxImportSource @tallied/render-cards */
// Renders a card: the frame every card shares, the layout a card supplies, its fonts and colors, and the card check.
//
// - The frame is the card's background and border (its layout's corner radius, CARD's border width and border roles, the
//   border taking its contrast role under prefers-contrast: more), and a <title> and <desc> the card is labelled by. Text is fitted to
//   the safe area, CARD.padding inside the edge; a clipPath along the inside of the border is only a backstop, there so
//   glyphs reaching above or below their line box aren't cut.
// - A layout gets the safe area's width and a context to fit text with, and returns its height and its tree, drawn
//   with the safe area's top-left corner at 0,0.
// - What's returned is the card check's output, never the markup as built: a card the check refuses throws.

import type { LanguageLogo } from "../cards/language-logos.ts";
import { type CardCheck, checkCard } from "../check/check-card.ts";
import { bidiSafe } from "../escape.ts";
import type { FontFiles } from "../fonts/faces.ts";
import type { RemoteSource } from "../fonts/remote-fonts.ts";
import { type Child, css, renderSvg } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { type CardText, prepareFonts } from "./fonts.ts";
import { CARD, type CardMode, type ExtraColor, type Preset, slug, type TypeStyle, themeCss } from "./theme.ts";

/** The card's widths, by name; their px values are the token file's card.width-narrow and card.width-wide. */
export const CARD_WIDTHS = ["narrow", "wide"] as const;
export type CardWidth = (typeof CARD_WIDTHS)[number];

/** How a card arranges its figures: Signal's hero number, Instrument's figure grid, or Ledger's ruled rows. */
export const CARD_LAYOUTS = ["signal", "instrument", "ledger"] as const;
export type CardLayout = (typeof CARD_LAYOUTS)[number];

/** Each layout's corner radius, from the card's tokens: Instrument's is squarer than Signal's, and Ledger's squarer still. */
export const FRAME_RADIUS: Readonly<Record<CardLayout, number>> = {
  signal: CARD.radius,
  instrument: CARD.radii.instrument,
  ledger: CARD.radii.ledger,
};

/** Where a card's language colors come from (core's CARD_LANGUAGE_COLORS; the Action's test keeps the two equal). */
export const LANGUAGE_COLOR_SOURCES = ["language", "preset"] as const;
export type LanguageColorSource = (typeof LANGUAGE_COLOR_SOURCES)[number];

/** What marks each language on a card (core's CARD_LANGUAGE_MARKS; the Action's test keeps the two equal). */
export const LANGUAGE_MARKS = ["logo", "square"] as const;
export type LanguageMark = (typeof LANGUAGE_MARKS)[number];

/**
 * How logos whose owners ask that they not be recolored are drawn, as cards/shared/languages.tsx's logoDrawing says
 * for each (core's CARD_LANGUAGE_LOGOS; the Action's test keeps the two equal).
 */
export const LANGUAGE_LOGO_RULES = ["respect", "recolor"] as const;
export type LanguageLogoRule = (typeof LANGUAGE_LOGO_RULES)[number];

/** Language logos by language name, as cards/language-logos.ts holds every one Tallied ships. */
export type LanguageLogoTable = Readonly<Record<string, LanguageLogo>>;

export interface CardLook {
  readonly layout: CardLayout;
  /**
   * Where language colors come from: each language's own, or the preset's chart colors. Left out, by preset
   * (cards/shared/language-colors.ts's colorSource).
   */
  readonly languageColors?: LanguageColorSource;
  /** What marks each language: its logo where it has one (the default), or a square in its color. */
  readonly languageMarks?: LanguageMark;
  /**
   * How a logo whose owner asks that it not be recolored is drawn: "respect" (the default) or "recolor", as
   * cards/shared/languages.tsx's logoDrawing says.
   */
  readonly languageLogos?: LanguageLogoRule;
  /**
   * The logos a card may draw, by language: left out, every logo Tallied ships (cards/language-logos.ts), as a run
   * draws. The dashboard's Card studio passes the ones it fetched for the data file's languages, since its script
   * carries none (its build swaps the logo table for an empty one, so a studio look without logos draws only squares);
   * a language with no logo here gets its square.
   */
  readonly logos?: LanguageLogoTable;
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
  /** Color classes the card adds to its style beside the preset's roles, such as each language's color. */
  readonly colors?: readonly ExtraColor[];
  /** Credits the card's artwork needs, such as a CC BY logo's, kept in its <metadata> and never drawn. */
  readonly credits?: readonly string[];
  /** Every text the layout may fit, each with its style, so the fonts can be prepared before layout. */
  readonly texts: readonly CardText[];
  layout(context: LayoutContext): Layout;
}

export interface RenderedCard {
  readonly svg: string;
  /**
   * The alt text for an <img> of the card: the description as bidiSafe leaves it, as <desc> shows it, not escaped.
   * Whatever writes it (a README, an HTML page) escapes it for that place, since it may hold outside text such as repo
   * names. It carries no bidi isolation, so a page that shows it as text should give it `dir="auto"` or isolate the
   * names in it. It has no language either: a screen reader reads it in the page's language, names included.
   */
  readonly alt: string;
  /** In px. */
  readonly width: number;
  readonly height: number;
  /** The `data:` URLs of the font subsets the card embeds, which checkCard needs to check it again. */
  readonly embeddedFonts: readonly string[];
  /** Whether some of its text has no face of its own and is drawn in the reader's fonts (card/fonts.ts). */
  readonly readerFonts: boolean;
}

export class CardRefusedError extends Error {
  readonly check: Extract<CardCheck, { ok: false }>;
  constructor(check: Extract<CardCheck, { ok: false }>) {
    super(`the card check refused the card: ${check.violations.map((v) => `${v.rule} (line ${v.line})`).join(", ")}`);
    this.check = check;
  }
}

/**
 * Renders `spec` with the preset fonts from `fontFiles` (the fonts folder, or a function the dashboard fetches them
 * with) and, when a card's text needs them, the remote fonts `remote` gives (remote.ts); without it, characters no
 * preset face covers fall to the reader's own fonts.
 */
export async function renderCard(spec: CardSpec, fontFiles: FontFiles, remote?: RemoteSource): Promise<RenderedCard> {
  const { look } = spec;
  if (!Object.hasOwn(CARD.widths, look.width)) throw new Error(`"${look.width}" isn't a card width`);
  if (!Object.hasOwn(FRAME_RADIUS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const radius = FRAME_RADIUS[look.layout];
  const cardWidth = CARD.widths[look.width];
  const pad = CARD.padding;
  const inner = cardWidth - pad * 2;
  const fonts = await prepareFonts(look.preset, spec.texts, fontFiles, remote);
  let layout: Layout;
  let embedded: Awaited<ReturnType<typeof fonts.embed>>;
  try {
    layout = spec.layout({ width: inner, fit: (style, text, maxWidth = inner) => fonts.fit(style, text, maxWidth) });
    embedded = await fonts.embed();
  } finally {
    fonts.dispose();
  }
  const height = Math.ceil(layout.height + pad * 2);
  const border = CARD.borderWidth;
  const svg = renderSvg(
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={cardWidth}
      height={height}
      viewBox={`0 0 ${cardWidth} ${height}`}
      role="img"
      aria-labelledby="card-title card-desc"
    >
      <title id="card-title">{spec.title}</title>
      <desc id="card-desc">{spec.description}</desc>
      {spec.credits !== undefined && spec.credits.length > 0 ? <metadata>{spec.credits.join(" ")}</metadata> : null}
      <style>{css(embedded.css + themeCss(look.preset, look.mode, spec.colors))}</style>
      <defs>
        <clipPath id="inside">
          <rect
            x={border}
            y={border}
            width={cardWidth - border * 2}
            height={height - border * 2}
            rx={Math.max(radius - border, 0)}
          />
        </clipPath>
      </defs>
      <rect
        class={`card-border fill-surface-card stroke-${slug(CARD.border)}`}
        x={border / 2}
        y={border / 2}
        width={cardWidth - border}
        height={height - border}
        rx={radius}
        stroke-width={border}
      />
      <g clip-path="url(#inside)">
        <g transform={`translate(${pad} ${pad})`}>{layout.tree}</g>
      </g>
    </svg>,
  );
  const checked = checkCard(svg, { embeddedFonts: embedded.urls });
  if (!checked.ok) throw new CardRefusedError(checked);
  return {
    svg: checked.svg,
    alt: bidiSafe(spec.description),
    width: cardWidth,
    height,
    embeddedFonts: embedded.urls,
    readerFonts: embedded.readerFonts,
  };
}
