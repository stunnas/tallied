// The parts of opentype.js 2.0.0 that Tallied's font manifest script and font tests use. The package ships no type
// declarations of its own.
declare module "opentype.js" {
  export interface Font {
    readonly tables: {
      readonly fvar?: {
        readonly axes: readonly { tag: string; minValue: number; defaultValue: number; maxValue: number }[];
      };
      readonly os2?: { readonly usWeightClass: number };
      /** The character map: glyph indexes by code point. */
      readonly cmap?: { readonly glyphIndexMap: Readonly<Record<string, number>> };
    };
    /** Each platform's name records, by record name ("copyright", "fontFamily", "license") or by ID ("256"). */
    readonly names: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>>;
    getAdvanceWidth(text: string, fontSize: number): number;
    charToGlyphIndex(char: string): number;
  }
  export function parse(buffer: ArrayBuffer): Font;
}
