// The @font-face rule that embeds a subset face in a card, under a neutral name chosen by the card (such as "f1"), so
// the card never names a font: some faces reserve their names for unmodified copies, and a subset is modified.

import { MAX_FONT_URL_CHARS } from "../check/allow.ts";
import { toBase64 } from "./harfbuzz-instance.ts";

const NAME = /^[a-z][a-z0-9]*$/;

export interface FontFace {
  /** The rule, for the card's style element. */
  readonly rule: string;
  /** The font's data: URL, which the card check must be told about (CheckOptions.embeddedFonts). */
  readonly url: string;
}

/** Throws when the name isn't a plain lowercase word or the font is past the card check's size cap. */
export function fontFace(name: string, font: Uint8Array, weight: number): FontFace {
  if (!NAME.test(name)) throw new Error(`"${name}" isn't a neutral face name (lowercase letters and digits)`);
  if (!Number.isInteger(weight) || weight < 1 || weight > 1000) throw new Error(`${weight} isn't a font weight`);
  const url = `data:font/ttf;base64,${toBase64(font)}`;
  if (url.length > MAX_FONT_URL_CHARS) {
    throw new Error(
      `the "${name}" face is ${url.length} characters as a data URL, over the cap of ${MAX_FONT_URL_CHARS}`,
    );
  }
  return { rule: `@font-face{font-family:"${name}";src:url("${url}") format("truetype");font-weight:${weight}}`, url };
}
