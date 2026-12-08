// A card's fonts: which faces draw each type style, measuring with them, and embedding only what the card draws.
//
// Each style draws through a chain of faces: the preset's face for the style's role (display, text or mono), then the
// preset's other faces, at the style's weight, so a character its own face lacks falls back to another embedded face
// first (measure.ts). When the style's text has characters none of those covers, and a remote source is given, the
// remote fonts that cover them come next, in remote-fonts.ts's order (Arabic, Hebrew, Chinese, Japanese, Korean, emoji),
// downloaded only then. After them comes the generic family, for characters no embedded face covers.
//
// Measuring needs a face before the card's final text is known, since fitting decides it, so it takes two passes:
// prepare() cuts each face down to every candidate text that may use it (plus "…") and loads shapers; after layout,
// embed() cuts each face again to just the characters it draws, and writes the @font-face rules under neutral names.
// The widths match: a face pinned at the same weight has the same advances in any subset, and the kerning between
// glyphs that are drawn stays with them.

import { bidiSafe } from "../escape.ts";
import { type FaceRequest, type FontFiles, subsetFace } from "../fonts/faces.ts";
import { fontFace } from "../fonts/font-face.ts";
import { REMOTE_FONTS, type RemoteFont, type RemoteSource, remoteFor } from "../fonts/remote-fonts.ts";
import { ELLIPSIS, type Fitted, fit, graphemes, neededCodePoints, runs } from "../text/measure.ts";
import { loadShaper, type Shaper } from "../text/shape.ts";
import { type FaceRole, faceFamilies, type Preset, STYLES, type TypeStyle } from "./theme.ts";

const GENERIC: Record<FaceRole, string> = { display: "sans-serif", text: "sans-serif", mono: "monospace" };

/** One face at one weight (and optical size, for faces that have one). */
interface Face {
  readonly key: string;
  readonly request: FaceRequest;
  /** Every candidate text that may use it, for the measuring subset. */
  readonly candidates: Set<string>;
  shaper?: Shaper;
  /** What it actually draws, gathered while fitting. */
  readonly drawn: Set<string>;
}

export interface CardText {
  readonly style: TypeStyle;
  readonly text: string;
}

export interface EmbeddedFonts {
  /** The @font-face rules and one class per type style (`.t-<style>`), for the card's <style>. */
  readonly css: string;
  /** The data: URLs embedded, which the card check must be told about. */
  readonly urls: readonly string[];
  /**
   * Whether some drawn text has no face of its own, in the preset or among the remote fonts given, so the reader's own
   * fonts draw it: what the dashboard's Card studio, which gives no remote fonts, says about such a card.
   */
  readonly readerFonts: boolean;
}

export interface CardFonts {
  /** `text` in `style`, fitted to `maxWidth` px. The text must be one of the candidates prepare() was given. */
  fit(style: TypeStyle, text: string, maxWidth: number): Fitted;
  /** Cuts each face to what was drawn and writes its rule. Disposes the shapers; fit() can't be used after. */
  embed(): Promise<EmbeddedFonts>;
  /** Frees the shapers without embedding, when rendering fails. */
  dispose(): void;
}

function chainFor(preset: Preset, style: TypeStyle): FaceRequest[] {
  const metrics = STYLES[style];
  const families = faceFamilies(preset);
  const order = [families[metrics.role], families.display, families.text, families.mono];
  const unique = order.filter((family, i) => order.indexOf(family) === i);
  return unique.map((family) => ({ family, weight: metrics.weight, opticalSize: metrics.size }));
}

const keyOf = (request: FaceRequest) => `${request.family}|${request.weight}|${request.opticalSize ?? ""}`;

/**
 * The remote fonts that draw the graphemes in `texts` that no face in `chain` covers, in remote-fonts.ts's order: for each
 * code point none of the chain's faces has, the first remote font that covers it.
 */
function remoteFontsFor(chain: readonly Face[], texts: Iterable<string>): RemoteFont[] {
  const covered = (cp: number) => chain.some((face) => face.shaper?.covers(cp));
  const wanted = new Set<string>();
  for (const text of texts) {
    for (const grapheme of graphemes(text)) {
      const needed = neededCodePoints(grapheme);
      if (chain.some((face) => needed.every((cp) => face.shaper?.covers(cp)))) continue;
      for (const cp of needed) {
        const font = covered(cp) ? undefined : remoteFor(cp);
        if (font !== undefined) wanted.add(font.family);
      }
    }
  }
  return REMOTE_FONTS.filter((font) => wanted.has(font.family));
}

export async function prepareFonts(
  preset: Preset,
  texts: readonly CardText[],
  fontFiles: FontFiles,
  remote?: RemoteSource,
): Promise<CardFonts> {
  const faces = new Map<string, Face>();
  const chains = new Map<TypeStyle, Face[]>();
  const allowed = new Map<TypeStyle, Set<string>>();
  /** The face for `request`, shared by every chain that asks for the same one. */
  const faceFor = (request: FaceRequest): Face => {
    const key = keyOf(request);
    let face = faces.get(key);
    if (face === undefined) {
      face = { key, request, candidates: new Set(), drawn: new Set() };
      faces.set(key, face);
    }
    return face;
  };
  // As bidiSafe leaves it, as escape.ts writes text, so the text measured is the text drawn and a control never asks
  // for a remote font.
  for (const { style, text: given } of texts) {
    const text = bidiSafe(given);
    if (!allowed.has(style)) allowed.set(style, new Set());
    allowed.get(style)?.add(text);
    if (!chains.has(style)) {
      chains.set(style, chainFor(preset, style).map(faceFor));
    }
    for (const face of chains.get(style) ?? []) face.candidates.add(text);
  }
  const dispose = () => {
    for (const face of faces.values()) face.shaper?.dispose();
  };
  const load = async (face: Face) => {
    const text = [...face.candidates, ELLIPSIS].join("");
    face.shaper = await loadShaper((await subsetFace(face.request, text, fontFiles, remote)).bytes);
  };
  /** Loads every face not loaded yet, at once (in the Card studio each is a fetch), and every load settles first. */
  const loadAll = async () => {
    const results = await Promise.allSettled([...faces.values()].filter((face) => face.shaper === undefined).map(load));
    const failed = results.find((result) => result.status === "rejected");
    if (failed !== undefined) throw failed.reason;
  };
  try {
    await loadAll();
    if (remote !== undefined) {
      for (const [style, chain] of chains) {
        const styleTexts = allowed.get(style) ?? [];
        // No remote font has an optical size axis, so one face serves every style at the same weight.
        const added = remoteFontsFor(chain, styleTexts).map((font) =>
          faceFor({ family: font.family, weight: STYLES[style].weight }),
        );
        for (const face of added) for (const text of styleTexts) face.candidates.add(text);
        chain.push(...added);
      }
      await loadAll();
    }
  } catch (error) {
    dispose();
    throw error;
  }
  // Each style's shapers, in its chain's order, so a run's face index points at the same face in both.
  const shaperChains = new Map<TypeStyle, Shaper[]>();
  for (const [style, chain] of chains) {
    shaperChains.set(
      style,
      chain.map((face) => {
        if (face.shaper === undefined) throw new Error("unreachable: a face's shaper wasn't loaded");
        return face.shaper;
      }),
    );
  }

  let embedded = false;
  let readerFonts = false;
  return {
    fit(style, given, maxWidth) {
      const text = bidiSafe(given);
      if (embedded) throw new Error("the card's fonts were already embedded");
      // The message names the style, never the text, which may be outside text such as a repo name.
      if (!allowed.get(style)?.has(text)) throw new Error(`a ${style} text wasn't given to prepareFonts`);
      const chain = chains.get(style) ?? [];
      const shapers = shaperChains.get(style) ?? [];
      const metrics = STYLES[style];
      const fitted = fit(text, shapers, metrics.size, maxWidth, metrics.letterSpacing);
      for (const run of runs(fitted.text, shapers)) {
        if (run.face !== undefined) chain[run.face]?.drawn.add(run.text);
        else if (run.text.trim() !== "") readerFonts = true;
      }
      return fitted;
    },
    async embed() {
      if (embedded) throw new Error("the card's fonts were already embedded");
      embedded = true;
      dispose();
      const names = new Map<string, string>();
      const rules: string[] = [];
      const urls: string[] = [];
      for (const face of faces.values()) {
        const text = [...face.drawn].join("");
        if (text === "") continue;
        const subset = await subsetFace(face.request, text, fontFiles, remote);
        const name = `f${names.size + 1}`;
        names.set(face.key, name);
        // Declared at the weight the style asks for, even when the family's nearest is another (VT323 has only 400):
        // a browser that thought the face lighter would draw a synthetic bold, wider than what was measured.
        const { rule, url } = fontFace(name, subset.bytes, face.request.weight);
        rules.push(rule);
        urls.push(url);
      }
      for (const [style, chain] of chains) {
        const metrics = STYLES[style];
        const families = chain
          .map((face) => names.get(face.key))
          .filter((name): name is string => name !== undefined)
          .map((name) => `"${name}"`);
        families.push(GENERIC[metrics.role]);
        const spacing = metrics.letterSpacing === 0 ? "" : `;letter-spacing:${metrics.letterSpacing}px`;
        rules.push(
          `.t-${style}{font-family:${families.join(",")};font-size:${metrics.size}px;font-weight:${metrics.weight}${spacing}}`,
        );
      }
      return { css: rules.join(""), urls, readerFonts };
    },
    dispose() {
      if (!embedded) dispose();
    },
  };
}
