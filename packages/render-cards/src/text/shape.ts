// Measures text with HarfBuzz's own shaper (harfbuzzjs's harfbuzz.wasm, the shaping engine Chromium uses), so kerning
// and other layout rules count: opentype.js skipped some faces' GPOS kerning and measured them up to 0.8% wide. The
// wasm is inlined at build time like the subsetter's (harfbuzz-wasm.ts) and run with the five small host functions it
// imports, instead of harfbuzzjs's Emscripten loader, which a bundle can't carry.
//
// A Shaper reads one face's bytes: the same pinned subset a card embeds, so the widths are the embedded font's.

import { fromBase64 } from "../fonts/base64.ts";
import {
  createFace,
  HarfBuzzAbort,
  HarfBuzzError,
  type HarfBuzzFace,
  isTrap,
  loader,
} from "../fonts/harfbuzz-instance.ts";
import { harfbuzzWasm } from "../fonts/harfbuzz-wasm.ts" with { type: "macro" };

/** The C functions this file calls, as the wasm exports them. Pointers and handles are numbers. */
interface HarfBuzz extends HarfBuzzFace {
  __wasm_call_ctors(): void;
  hb_face_get_upem(face: number): number;
  hb_font_create(face: number): number;
  hb_font_destroy(font: number): void;
  hb_font_get_nominal_glyph(font: number, unicode: number, glyph: number): number;
  hb_buffer_create(): number;
  hb_buffer_destroy(buffer: number): void;
  hb_buffer_add_utf16(buffer: number, text: number, length: number, offset: number, itemLength: number): void;
  hb_buffer_guess_segment_properties(buffer: number): void;
  hb_buffer_get_length(buffer: number): number;
  hb_buffer_get_glyph_infos(buffer: number, length: number): number;
  hb_buffer_get_glyph_positions(buffer: number, length: number): number;
  hb_shape(font: number, buffer: number, features: number, featureCount: number): void;
}

/**
 * Text made only of default-ignorable code points, such as joiners and variation selectors: what HarfBuzz drops when
 * shaping. Wider than measure.ts's IGNORABLE, which only says which code points don't decide a grapheme's face.
 */
const INVISIBLE_ONLY = /^\p{Default_Ignorable_Code_Point}+$/u;

/** hb_glyph_info_t and hb_glyph_position_t are each five 32-bit fields. */
const RECORD_BYTES = 20;
const PAGE = 65536;

/**
 * The most UTF-16 code units shape() takes. No card line holds anywhere near this many; past it, HarfBuzz may stop
 * shaping early and return a short width, so longer text is refused, and fit() cuts it to this before measuring.
 */
export const MAX_SHAPE_UNITS = 2000;

const shaper = loader(async () => {
  let memory: WebAssembly.Memory | undefined;
  const abort = () => {
    throw new HarfBuzzAbort("HarfBuzz's shaper aborted");
  };
  const imports = {
    env: {
      _abort_js: abort,
      _emscripten_runtime_keepalive_clear: () => {},
      _setitimer_js: () => 0,
      // Grows the wasm's memory to at least `requested` bytes, as Emscripten's own loader does: 1 when the memory is
      // now that big, 0 when it couldn't grow. The size arrives as a signed 32-bit number, so it's read unsigned.
      emscripten_resize_heap: (requested: number) => {
        if (memory === undefined) return 0;
        const wanted = requested >>> 0;
        const have = memory.buffer.byteLength;
        if (wanted <= have) return 1;
        try {
          memory.grow(Math.ceil((wanted - have) / PAGE));
        } catch {
          return 0;
        }
        return memory.buffer.byteLength >= wanted ? 1 : 0;
      },
    },
    wasi_snapshot_preview1: { proc_exit: abort },
  };
  const { instance } = await WebAssembly.instantiate(fromBase64(harfbuzzWasm("harfbuzz.wasm")), imports);
  const hb = instance.exports as unknown as HarfBuzz;
  memory = hb.memory;
  hb.__wasm_call_ctors();
  return hb;
});

export interface Shaped {
  /** The text's advance width in em: font units divided by the face's units per em. */
  readonly em: number;
  /** Whether any character came out as the face's missing-glyph box. */
  readonly missing: boolean;
}

/**
 * One face, ready to shape text. Call dispose() when done: it frees the face inside the wasm. If HarfBuzz traps or
 * aborts, every shaper in that instance stops working and throws; load new ones.
 */
export interface Shaper {
  /** Whether the face has a glyph for the code point. */
  covers(codePoint: number): boolean;
  /** Throws for text longer than MAX_SHAPE_UNITS. */
  shape(text: string): Shaped;
  dispose(): void;
}

/** The tables a face needs before it can be measured: its header, character map and horizontal metrics. */
const REQUIRED_TABLES = ["head", "cmap", "hhea", "hmtx"];

/**
 * Why `font` isn't a TrueType or OpenType font with the tables a shaper needs, or undefined when it is. HarfBuzz reads
 * anything else as an empty face rather than failing, so the check is made here, on the font's table directory.
 */
export function fontProblem(font: Uint8Array): string | undefined {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  if (font.byteLength < 12 || ![0x00010000, 0x74727565, 0x4f54544f].includes(view.getUint32(0))) {
    return "the bytes aren't a TrueType or OpenType font";
  }
  const count = view.getUint16(4);
  if (12 + count * 16 > font.byteLength) return "the font's table directory runs past its end";
  const tags = new Set<string>();
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    const offset = view.getUint32(at + 8);
    const length = view.getUint32(at + 12);
    if (offset + length > font.byteLength) return "a table runs past the font's end";
    tags.add(String.fromCharCode(...font.subarray(at, at + 4)));
  }
  const missing = REQUIRED_TABLES.filter((table) => !tags.has(table));
  return missing.length === 0 ? undefined : `the font has no ${missing.join(", ")} table`;
}

/** A shaper for the face in `font`. Throws when it isn't a font a shaper can read (fontProblem). */
export async function loadShaper(font: Uint8Array): Promise<Shaper> {
  const problem = fontProblem(font);
  if (problem !== undefined) throw new Error(problem);
  const hb = await shaper.get();
  // Runs `work` in the instance, poisoning it if HarfBuzz traps or aborts; `cleanUp` runs after, unless it did.
  const run = <T>(work: () => T, cleanUp: () => void = () => {}): T => {
    shaper.assertUsable(hb);
    let trapped = false;
    try {
      return work();
    } catch (error) {
      if (isTrap(error)) {
        trapped = true;
        shaper.poison(hb);
      }
      throw error;
    } finally {
      if (!trapped) cleanUp();
    }
  };

  let data = 0;
  let face = 0;
  let fontHandle = 0;
  let glyph = 0;
  const free = () => {
    if (glyph !== 0) hb.free(glyph);
    if (fontHandle !== 0) hb.hb_font_destroy(fontHandle);
    if (face !== 0) hb.hb_face_destroy(face);
    if (data !== 0) hb.free(data);
  };
  let ready = false;
  const upem = run(
    () => {
      ({ data, face } = createFace(hb, font));
      const unitsPerEm = hb.hb_face_get_upem(face);
      fontHandle = hb.hb_font_create(face);
      glyph = hb.malloc(4);
      // A guard: fontProblem has already required a head table, so units per em shouldn't be 0.
      if (unitsPerEm === 0 || fontHandle === 0 || glyph === 0)
        throw new HarfBuzzError("HarfBuzz couldn't read the font");
      ready = true;
      return unitsPerEm;
    },
    () => {
      if (!ready) free();
    },
  );

  let disposed = false;
  const assertLive = () => {
    if (disposed) throw new Error("the shaper was disposed");
  };
  return {
    covers(codePoint) {
      assertLive();
      return run(() => hb.hb_font_get_nominal_glyph(fontHandle, codePoint, glyph) !== 0);
    },
    shape(text) {
      assertLive();
      if (text === "") return { em: 0, missing: false };
      if (text.length > MAX_SHAPE_UNITS) throw new Error(`text over ${MAX_SHAPE_UNITS} UTF-16 code units isn't shaped`);
      let buffer = 0;
      let utf16 = 0;
      return run(
        () => {
          buffer = hb.hb_buffer_create();
          utf16 = hb.malloc(text.length * 2);
          if (buffer === 0 || utf16 === 0) throw new HarfBuzzError("HarfBuzz ran out of memory for the text");
          const units = new Uint16Array(hb.memory.buffer, utf16, text.length);
          for (let i = 0; i < text.length; i++) units[i] = text.charCodeAt(i);
          hb.hb_buffer_add_utf16(buffer, utf16, text.length, 0, text.length);
          hb.hb_buffer_guess_segment_properties(buffer);
          hb.hb_shape(fontHandle, buffer, 0, 0);
          const count = hb.hb_buffer_get_length(buffer);
          // HarfBuzz drops invisible formatting characters, so text of only those shapes to nothing. Otherwise no
          // glyphs means a failed allocation inside HarfBuzz, which empties the buffer rather than failing.
          if (count === 0) {
            if (INVISIBLE_ONLY.test(text)) return { em: 0, missing: false };
            throw new HarfBuzzError("HarfBuzz couldn't shape the text");
          }
          const infos = hb.hb_buffer_get_glyph_infos(buffer, 0);
          const positions = hb.hb_buffer_get_glyph_positions(buffer, 0);
          // Read after shaping: shaping may grow the memory, which replaces its buffer.
          const view = new DataView(hb.memory.buffer);
          let advance = 0;
          let missing = false;
          for (let i = 0; i < count; i++) {
            if (view.getUint32(infos + i * RECORD_BYTES, true) === 0) missing = true;
            advance += view.getInt32(positions + i * RECORD_BYTES, true);
          }
          return { em: advance / upem, missing };
        },
        () => {
          if (utf16 !== 0) hb.free(utf16);
          if (buffer !== 0) hb.hb_buffer_destroy(buffer);
        },
      );
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      // An instance that failed is never touched again, so its memory goes with it.
      if (!shaper.isPoisoned(hb)) free();
    },
  };
}
