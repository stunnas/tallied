// Finds the file and axis settings for a face at a weight: from fonts/fonts.json, the font files Tallied ships, taken
// from github.com/google/fonts (see scripts/font-manifest.ts), or from fonts/remote.json, the fonts for other scripts
// a run downloads when a card needs them (remote.ts). A variable font is pinned at the weight, clamped to its range;
// a family of static files gives the file nearest the weight.

import { readFile } from "node:fs/promises";
import manifest from "../../fonts/fonts.json";
import { type RemoteSource, remoteFont } from "./remote.ts";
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

/** Every family with files in fonts/; the remote families are in remote.ts. */
export const FONT_FAMILIES: readonly string[] = Object.keys(FAMILIES);

export interface FaceChoice {
  /** The file's path inside the fonts folder, such as "geist/Geist[wght].ttf", or its google/fonts path for a remote font. */
  readonly path: string;
  /** Whether the file is a remote font, which a RemoteSource supplies. */
  readonly remote: boolean;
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

function pin(request: FaceRequest, ranges: Readonly<Record<string, Range>>): Record<string, number> {
  const axes: Record<string, number> = {};
  for (const [axis, range] of Object.entries(ranges)) {
    if (axis === "wght") axes[axis] = clamp(request.weight, range);
    else if (axis === "opsz" && request.opticalSize !== undefined) axes[axis] = clamp(request.opticalSize, range);
    else axes[axis] = range[1];
  }
  return axes;
}

/** The file and settings that draw `request`. Throws for a family Tallied neither ships nor downloads. */
export function chooseFace(request: FaceRequest): FaceChoice {
  const remote = remoteFont(request.family);
  if (remote !== undefined) {
    const axes = pin(request, remote.axes);
    return { path: `${remote.folder}/${remote.file}`, remote: true, weight: axes.wght ?? request.weight, axes };
  }
  const family = Object.hasOwn(FAMILIES, request.family) ? FAMILIES[request.family] : undefined;
  if (family === undefined) throw new Error(`no font files for "${request.family}"`);
  const variable = family.files.find((file) => file.axes !== undefined);
  if (variable?.axes !== undefined) {
    const axes = pin(request, variable.axes);
    return { path: `${family.folder}/${variable.file}`, remote: false, weight: axes.wght ?? request.weight, axes };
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
  return { path: `${family.folder}/${file.file}`, remote: false, weight: file.weight ?? request.weight, axes: {} };
}

export interface SubsetFace extends FaceChoice {
  readonly bytes: Uint8Array;
}

/**
 * `request`'s face cut down to `text`, read from `fontsDir` (the fonts folder, such as packages/render-cards/fonts in
 * the repo, as a URL ending in "/"), or from `remote` for a remote font. Throws for a remote font without one.
 */
export async function subsetFace(
  request: FaceRequest,
  text: string,
  fontsDir: URL,
  remote?: RemoteSource,
): Promise<SubsetFace> {
  if (!fontsDir.pathname.endsWith("/")) throw new Error(`the fonts folder ${fontsDir.href} must end in "/"`);
  const choice = chooseFace(request);
  let font: Uint8Array;
  if (choice.remote) {
    const pinned = remoteFont(request.family);
    if (remote === undefined || pinned === undefined) throw new Error(`${request.family} needs a remote font source`);
    font = await remote.get(pinned);
  } else font = new Uint8Array(await readFile(new URL(encodeURI(choice.path), fontsDir)));
  return { ...choice, bytes: await subsetFont(font, { text, axes: choice.axes }) };
}
