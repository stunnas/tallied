// The parts of opentype.js 2.0.0 that Tallied uses. The package ships no type declarations of its own.
declare module "opentype.js" {
  export interface Font {
    readonly unitsPerEm: number;
    readonly numGlyphs: number;
    readonly tables: {
      readonly fvar?: {
        readonly axes: readonly { tag: string; minValue: number; defaultValue: number; maxValue: number }[];
      };
      readonly os2?: { readonly usWeightClass: number };
      readonly name?: unknown;
    };
    getAdvanceWidth(
      text: string,
      fontSize: number,
      options?: { kerning?: boolean; features?: Record<string, boolean> },
    ): number;
    charToGlyphIndex(char: string): number;
  }
  export function parse(buffer: ArrayBuffer): Font;
}
