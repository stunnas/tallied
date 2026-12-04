// Cuts a font down to the characters a card uses, with every variation axis pinned, using HarfBuzz's own subsetter
// (harfbuzzjs's harfbuzz-subset.wasm). The result is a plain TrueType font, usually a few kilobytes for a card's text:
// one weight, no variations, and no names but its copyright and license notices and its style and axis labels, so a
// card names the face only by its neutral @font-face name (font-face.ts), never as a modified copy of a named font.

import { harfbuzzSubsetWasm } from "./harfbuzz-wasm.ts" with { type: "macro" };

/** The C functions this file calls, as the wasm exports them. Pointers and handles are numbers. */
interface HarfBuzz {
  readonly memory: WebAssembly.Memory;
  _initialize(): void;
  malloc(size: number): number;
  free(pointer: number): void;
  hb_blob_create(data: number, length: number, mode: number, userData: number, destroy: number): number;
  hb_blob_destroy(blob: number): void;
  hb_blob_get_data(blob: number, length: number): number;
  hb_blob_get_length(blob: number): number;
  hb_face_create(blob: number, index: number): number;
  hb_face_destroy(face: number): void;
  hb_face_reference_blob(face: number): number;
  hb_set_add(set: number, value: number): void;
  hb_set_clear(set: number): void;
  hb_subset_input_create_or_fail(): number;
  hb_subset_input_destroy(input: number): void;
  hb_subset_input_set(input: number, which: number): number;
  hb_subset_input_unicode_set(input: number): number;
  hb_subset_input_pin_all_axes_to_default(input: number, face: number): number;
  hb_subset_input_pin_axis_location(input: number, face: number, tag: number, value: number): number;
  hb_subset_or_fail(face: number, input: number): number;
}

const MEMORY_MODE_WRITABLE = 2;
const SETS_NAME_ID = 4;
/**
 * The standard name records a subset keeps: copyright (0), license description (13) and license URL (14). HarfBuzz also
 * keeps the style and axis labels the font's own tables refer to.
 */
const KEPT_NAME_IDS = [0, 13, 14];

let loaded: Promise<HarfBuzz> | undefined;

/** The subsetter, loaded once. A failed load is forgotten, so the next call tries again. */
function harfbuzz(): Promise<HarfBuzz> {
  loaded ??= WebAssembly.instantiate(Uint8Array.from(atob(harfbuzzSubsetWasm()), (c) => c.charCodeAt(0)))
    .then(({ instance }) => {
      const hb = instance.exports as unknown as HarfBuzz;
      hb._initialize();
      return hb;
    })
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}

/** An OpenType tag such as "wght" as the 32-bit number HarfBuzz takes. */
function tag(name: string): number {
  if (!/^[\x20-\x7e]{4}$/.test(name)) throw new Error(`"${name}" isn't a four-character axis tag`);
  return [...name].reduce((value, char) => value * 256 + char.charCodeAt(0), 0);
}

export interface SubsetOptions {
  /** Every character the font must draw; others are left out. */
  readonly text: string;
  /** Where to pin each variation axis, by tag. Axes not named are pinned to their defaults. */
  readonly axes: Readonly<Record<string, number>>;
}

/**
 * The subset font's bytes. Throws for empty text, and when the font can't be read or subset, an axis isn't in it, or HarfBuzz runs out of
 * memory. Everything HarfBuzz allocates is freed on every path but a trap inside the wasm, where the whole instance is
 * dropped instead and the next call loads a fresh one.
 */
export async function subsetFont(font: Uint8Array, options: SubsetOptions): Promise<Uint8Array> {
  // A subset of no characters has no character map, which browsers and font readers refuse.
  if (options.text === "") throw new Error("there's no text to subset the font for");
  const hb = await harfbuzz();
  let input = 0;
  let data = 0;
  let face = 0;
  let result = 0;
  let resultBlob = 0;
  let trapped = false;
  try {
    input = hb.hb_subset_input_create_or_fail();
    if (input === 0) throw new Error("HarfBuzz couldn't start a subset");
    data = hb.malloc(font.byteLength);
    if (data === 0) throw new Error("HarfBuzz ran out of memory for the font");
    new Uint8Array(hb.memory.buffer).set(font, data);
    const blob = hb.hb_blob_create(data, font.byteLength, MEMORY_MODE_WRITABLE, 0, 0);
    face = hb.hb_face_create(blob, 0);
    hb.hb_blob_destroy(blob);

    const unicodes = hb.hb_subset_input_unicode_set(input);
    for (const char of options.text) hb.hb_set_add(unicodes, char.codePointAt(0) ?? 0);
    const names = hb.hb_subset_input_set(input, SETS_NAME_ID);
    hb.hb_set_clear(names);
    for (const id of KEPT_NAME_IDS) hb.hb_set_add(names, id);

    hb.hb_subset_input_pin_all_axes_to_default(input, face);
    for (const [axis, value] of Object.entries(options.axes)) {
      if (!hb.hb_subset_input_pin_axis_location(input, face, tag(axis), value)) {
        throw new Error(`the font has no "${axis}" axis to pin`);
      }
    }

    result = hb.hb_subset_or_fail(face, input);
    if (result === 0) throw new Error("HarfBuzz couldn't subset the font");
    resultBlob = hb.hb_face_reference_blob(result);
    const start = hb.hb_blob_get_data(resultBlob, 0);
    const bytes = new Uint8Array(hb.memory.buffer).slice(start, start + hb.hb_blob_get_length(resultBlob));
    if (bytes.byteLength === 0) throw new Error("HarfBuzz couldn't subset the font");
    return bytes;
  } catch (error) {
    // A trap leaves the instance's memory in an unknown state: don't clean up inside it, and don't use it again.
    if (error instanceof WebAssembly.RuntimeError) {
      trapped = true;
      loaded = undefined;
    }
    throw error;
  } finally {
    if (!trapped) cleanUp();
  }

  function cleanUp() {
    if (resultBlob !== 0) hb.hb_blob_destroy(resultBlob);
    if (result !== 0) hb.hb_face_destroy(result);
    if (face !== 0) hb.hb_face_destroy(face);
    if (input !== 0) hb.hb_subset_input_destroy(input);
    if (data !== 0) hb.free(data);
  }
}
