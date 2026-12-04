// Measures text the way a browser lays it out, with HarfBuzz's own shaper (harfbuzzjs's harfbuzz.wasm, the engine
// Chromium uses), so kerning and other layout rules count: opentype.js skipped some faces' GPOS kerning and measured
// them up to 0.8% wide. The wasm is inlined at build time like the subsetter's (harfbuzz-wasm.ts) and run with the
// five small host functions it imports, instead of harfbuzzjs's Emscripten loader, which a bundle can't carry.
//
// A Shaper reads one face's bytes: the same pinned subset a card embeds, so the widths are the embedded font's.

import { harfbuzzWasm } from "../fonts/harfbuzz-wasm.ts" with { type: "macro" };

/** The C functions this file calls, as the wasm exports them. Pointers and handles are numbers. */
interface HarfBuzz {
  readonly memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  malloc(size: number): number;
  free(pointer: number): void;
  hb_blob_create(data: number, length: number, mode: number, userData: number, destroy: number): number;
  hb_blob_destroy(blob: number): void;
  hb_face_create(blob: number, index: number): number;
  hb_face_destroy(face: number): void;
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

const MEMORY_MODE_WRITABLE = 2;
/** hb_glyph_info_t and hb_glyph_position_t are each five 32-bit fields. */
const RECORD_BYTES = 20;
const PAGE = 65536;

let loaded: Promise<HarfBuzz> | undefined;

/** The shaper, loaded once. A failed load is forgotten, so the next call tries again. */
function harfbuzz(): Promise<HarfBuzz> {
  let memory: WebAssembly.Memory | undefined;
  const abort = () => {
    throw new Error("HarfBuzz's shaper aborted");
  };
  const imports = {
    env: {
      _abort_js: abort,
      _emscripten_runtime_keepalive_clear: () => {},
      _setitimer_js: () => 0,
      // Grows the wasm's memory to at least `requested` bytes, as Emscripten's own loader does; 0 means it couldn't.
      emscripten_resize_heap: (requested: number) => {
        if (memory === undefined) return 0;
        const pages = Math.ceil((requested - memory.buffer.byteLength) / PAGE);
        try {
          memory.grow(Math.max(pages, 1));
          return 1;
        } catch {
          return 0;
        }
      },
    },
    wasi_snapshot_preview1: { proc_exit: abort },
  };
  loaded ??= WebAssembly.instantiate(
    Uint8Array.from(atob(harfbuzzWasm("harfbuzz.wasm")), (c) => c.charCodeAt(0)),
    imports,
  )
    .then(({ instance }) => {
      const hb = instance.exports as unknown as HarfBuzz;
      memory = hb.memory;
      hb.__wasm_call_ctors();
      return hb;
    })
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}

export interface Shaped {
  /** The text's advance width in em: font units divided by the face's units per em. */
  readonly em: number;
  /** Whether any character came out as the face's missing-glyph box. */
  readonly missing: boolean;
}

/** One face, ready to shape text. Call dispose() when done: it frees the face inside the wasm. */
export interface Shaper {
  /** Whether the face has a glyph for the code point. */
  covers(codePoint: number): boolean;
  shape(text: string): Shaped;
  dispose(): void;
}

/** The first four bytes of a TrueType or OpenType font: version 1.0, "true" or "OTTO". */
const SFNT = new Set([0x00010000, 0x74727565, 0x4f54544f]);

/** A shaper for the face in `font` (TrueType or OpenType bytes). Throws for anything else. */
export async function loadShaper(font: Uint8Array): Promise<Shaper> {
  // HarfBuzz reads bytes that aren't a font as an empty face rather than failing, so they're checked here.
  if (font.byteLength < 12 || !SFNT.has(new DataView(font.buffer, font.byteOffset, 4).getUint32(0))) {
    throw new Error("the bytes aren't a TrueType or OpenType font");
  }
  const hb = await harfbuzz();
  const data = hb.malloc(font.byteLength);
  if (data === 0) throw new Error("HarfBuzz ran out of memory for the font");
  new Uint8Array(hb.memory.buffer).set(font, data);
  const blob = hb.hb_blob_create(data, font.byteLength, MEMORY_MODE_WRITABLE, 0, 0);
  const face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);
  const upem = hb.hb_face_get_upem(face);
  const handle = hb.hb_font_create(face);
  const glyph = hb.malloc(4);
  if (upem === 0 || handle === 0 || glyph === 0) {
    if (glyph !== 0) hb.free(glyph);
    if (handle !== 0) hb.hb_font_destroy(handle);
    hb.hb_face_destroy(face);
    hb.free(data);
    throw new Error("HarfBuzz couldn't read the font");
  }
  let disposed = false;
  const live = () => {
    if (disposed) throw new Error("the shaper was disposed");
  };
  return {
    covers(codePoint) {
      live();
      return hb.hb_font_get_nominal_glyph(handle, codePoint, glyph) !== 0;
    },
    shape(text) {
      live();
      if (text === "") return { em: 0, missing: false };
      const buffer = hb.hb_buffer_create();
      const utf16 = hb.malloc(text.length * 2);
      try {
        if (buffer === 0 || utf16 === 0) throw new Error("HarfBuzz ran out of memory for the text");
        const units = new Uint16Array(hb.memory.buffer, utf16, text.length);
        for (let i = 0; i < text.length; i++) units[i] = text.charCodeAt(i);
        hb.hb_buffer_add_utf16(buffer, utf16, text.length, 0, text.length);
        hb.hb_buffer_guess_segment_properties(buffer);
        hb.hb_shape(handle, buffer, 0, 0);
        const count = hb.hb_buffer_get_length(buffer);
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
      } finally {
        if (utf16 !== 0) hb.free(utf16);
        if (buffer !== 0) hb.hb_buffer_destroy(buffer);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      hb.free(glyph);
      hb.hb_font_destroy(handle);
      hb.hb_face_destroy(face);
      hb.free(data);
    },
  };
}
