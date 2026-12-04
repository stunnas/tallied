// Cuts a font down to the characters a card uses, with every variation axis pinned, using HarfBuzz's own subsetter
// (harfbuzzjs's harfbuzz-subset.wasm). The result is a plain TrueType font of a few kilobytes: one weight, no
// variations, and no names but its copyright and license notices, so a card names the face only by its neutral
// @font-face name (font-face.ts) and never as a modified copy of a font with a reserved name.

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
/** The name records a subset keeps: copyright (0), license description (13) and license URL (14). */
const KEPT_NAME_IDS = [0, 13, 14];

let loaded: Promise<HarfBuzz> | undefined;

function harfbuzz(): Promise<HarfBuzz> {
  loaded ??= WebAssembly.instantiate(Uint8Array.from(atob(harfbuzzSubsetWasm()), (c) => c.charCodeAt(0))).then(
    ({ instance }) => {
      const hb = instance.exports as unknown as HarfBuzz;
      hb._initialize();
      return hb;
    },
  );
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

/** The subset font's bytes. Throws when HarfBuzz can't read the font, an axis isn't in it, or the subset fails. */
export async function subsetFont(font: Uint8Array, options: SubsetOptions): Promise<Uint8Array> {
  const hb = await harfbuzz();
  const input = hb.hb_subset_input_create_or_fail();
  if (input === 0) throw new Error("HarfBuzz couldn't start a subset");
  const data = hb.malloc(font.byteLength);
  let face = 0;
  try {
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

    const result = hb.hb_subset_or_fail(face, input);
    if (result === 0) throw new Error("HarfBuzz couldn't subset the font");
    const resultBlob = hb.hb_face_reference_blob(result);
    const start = hb.hb_blob_get_data(resultBlob, 0);
    const bytes = new Uint8Array(hb.memory.buffer).slice(start, start + hb.hb_blob_get_length(resultBlob));
    hb.hb_blob_destroy(resultBlob);
    hb.hb_face_destroy(result);
    if (bytes.byteLength === 0) throw new Error("HarfBuzz returned an empty font");
    return bytes;
  } finally {
    if (face !== 0) hb.hb_face_destroy(face);
    hb.hb_subset_input_destroy(input);
    hb.free(data);
  }
}
