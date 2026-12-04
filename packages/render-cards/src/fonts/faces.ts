// Finds the file and axis settings for a face at a weight, from fonts/fonts.json: the font files Tallied ships, taken
// from github.com/google/fonts (see scripts/font-manifest.ts). A variable font is pinned at the weight, clamped to
// its range; a family of static files gives the file nearest the weight.

import { readFile } from "node:fs/promises";
import manifest from "../../fonts/fonts.json";
import { subsetFont } from "./subset.ts";

type Range = readonly [min: number, defaultValue: number, max: number];
interface ManifestFile {
  readonly file: string;
  readonly sha256: string;
  readonly axes?: Readonly<Record<string, Range>>;
  readonly weight?: number;
}
interface ManifestFamily {
  readonly folder: string;
  readonly files: readonly ManifestFile[];
}

const FAMILIES = manifest.families as unknown as Readonly<Record<string, ManifestFamily>>;

/** Every family with files in fonts/. */
export const FONT_FAMILIES: readonly string[] = Object.keys(FAMILIES);

export interface FaceChoice {
  /** The file's path inside the fonts folder, such as "geist/Geist[wght].ttf". */
  readonly path: string;
  /** The weight the face is drawn at, after clamping to what the family has. */
  readonly weight: number;
  /** Where to pin each variation axis; empty for a static file. */
  readonly axes: Readonly<Record<string, number>>;
}

export interface FaceRequest {
  readonly family: string;
  readonly weight: number;
  /** The size the text is set at, in px, for a face with an optical size axis. Its default is used without it. */
  readonly opticalSize?: number;
}

const clamp = (value: number, [min, , max]: Range) => Math.min(max, Math.max(min, value));

/** The file and settings that draw `request`. Throws for a family Tallied doesn't ship. */
export function chooseFace(request: FaceRequest): FaceChoice {
  const family = Object.hasOwn(FAMILIES, request.family) ? FAMILIES[request.family] : undefined;
  if (family === undefined) throw new Error(`no font files for "${request.family}"`);
  const variable = family.files.find((file) => file.axes !== undefined);
  if (variable?.axes !== undefined) {
    const axes: Record<string, number> = {};
    for (const [axis, range] of Object.entries(variable.axes)) {
      if (axis === "wght") axes[axis] = clamp(request.weight, range);
      else if (axis === "opsz" && request.opticalSize !== undefined) axes[axis] = clamp(request.opticalSize, range);
      else axes[axis] = range[1];
    }
    return { path: `${family.folder}/${variable.file}`, weight: axes.wght ?? request.weight, axes };
  }
  // Static files: the nearest weight, and on a tie the heavier one above 500 and the lighter one up to it.
  const ranked = [...family.files].sort((a, b) => {
    const da = Math.abs((a.weight ?? 400) - request.weight);
    const db = Math.abs((b.weight ?? 400) - request.weight);
    if (da !== db) return da - db;
    return request.weight > 500 ? (b.weight ?? 0) - (a.weight ?? 0) : (a.weight ?? 0) - (b.weight ?? 0);
  });
  const file = ranked[0];
  if (file === undefined) throw new Error(`"${request.family}" has no font files`);
  return { path: `${family.folder}/${file.file}`, weight: file.weight ?? request.weight, axes: {} };
}

export interface SubsetFace extends FaceChoice {
  readonly bytes: Uint8Array;
}

/**
 * `request`'s face cut down to `text`, read from `fontsDir`: the fonts folder, such as packages/render-cards/fonts in
 * the repo, as a URL ending in "/".
 */
export async function subsetFace(request: FaceRequest, text: string, fontsDir: URL): Promise<SubsetFace> {
  if (!fontsDir.pathname.endsWith("/")) throw new Error(`the fonts folder ${fontsDir.href} must end in "/"`);
  const choice = chooseFace(request);
  const font = new Uint8Array(await readFile(new URL(encodeURI(choice.path), fontsDir)));
  return { ...choice, bytes: await subsetFont(font, { text, axes: choice.axes }) };
}
