// Finds the file and axis settings for a face at a weight: from fonts/fonts.json, the font files Tallied ships, taken
// from github.com/google/fonts (see scripts/font-manifest.ts), or from fonts/remote.json, the fonts for other scripts
// a run downloads when a card needs them (remote-fonts.ts lists them, remote.ts downloads them). A variable font is
// pinned at the weight, clamped to its range; a family of static files gives the file nearest the weight.

import { readFile } from "node:fs/promises";
import manifest from "../../fonts/fonts.json";
import { type Range, type RemoteFont, type RemoteSource, remoteFont } from "./remote-fonts.ts";
import { subsetFont } from "./subset.ts";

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

/** Every family with files in fonts/; the remote families are in remote-fonts.ts. */
export const FONT_FAMILIES: readonly string[] = Object.keys(FAMILIES);

export interface FaceChoice {
  /** The file's path inside the fonts folder, such as "geist/Geist[wght].ttf", or its path under google/fonts' `ofl/` for a remote font. */
  readonly path: string;
  /** The remote font, for a family a RemoteSource supplies; undefined for a font in the repo. */
  readonly remote?: RemoteFont;
  /** The file's SHA-256 as fonts/fonts.json records it, for a font in the repo; undefined for a remote font. */
  readonly sha256?: string;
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
    return { path: `${remote.folder}/${remote.file}`, remote, weight: axes.wght ?? request.weight, axes };
  }
  const family = Object.hasOwn(FAMILIES, request.family) ? FAMILIES[request.family] : undefined;
  if (family === undefined) throw new Error(`no font files for "${request.family}"`);
  const variable = family.files.find((file) => file.axes !== undefined);
  if (variable?.axes !== undefined) {
    const axes = pin(request, variable.axes);
    return {
      path: `${family.folder}/${variable.file}`,
      sha256: variable.sha256,
      weight: axes.wght ?? request.weight,
      axes,
    };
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
  return {
    path: `${family.folder}/${file.file}`,
    sha256: file.sha256,
    weight: file.weight ?? request.weight,
    axes: {},
  };
}

export interface SubsetFace extends FaceChoice {
  readonly bytes: Uint8Array;
}

/**
 * Where the fonts Tallied ships come from: the fonts folder (such as packages/render-cards/fonts in the repo, as a URL
 * ending in "/"), or a function that returns a file's bytes by its path in that folder and its SHA-256 in
 * fonts/fonts.json, such as the dashboard fetching them from its own site. A function's bytes are checked against that
 * SHA-256 before use, so a stale, cut-off or mismatched file is refused rather than drawn with; it's a check on the
 * files beside the script, not against whoever deploys both. The folder is the build's own.
 */
export type FontFiles = URL | ((path: string, sha256: string) => Promise<Uint8Array>);

/** A font file's bytes from `fonts`, checked against `sha256` when they come from a function. */
export async function readFontFile(fonts: FontFiles, path: string, sha256: string | undefined): Promise<Uint8Array> {
  if (fonts instanceof URL) {
    if (!fonts.pathname.endsWith("/")) throw new Error(`the fonts folder ${fonts.href} must end in "/"`);
    return new Uint8Array(await readFile(new URL(encodeURI(path), fonts)));
  }
  if (sha256 === undefined) throw new Error(`${path} has no recorded SHA-256`);
  const bytes = await fonts(path, sha256);
  // A copy, so the digest reads an ArrayBuffer whatever buffer the function's bytes sit in.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
  const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  if (hex !== sha256) throw new Error(`${path} isn't the font Tallied ships (its SHA-256 differs)`);
  return bytes;
}

/**
 * `request`'s face cut down to `text`, read from `fonts`, or from `remote` for a remote font. Throws for a remote font
 * without one.
 */
export async function subsetFace(
  request: FaceRequest,
  text: string,
  fonts: FontFiles,
  remote?: RemoteSource,
): Promise<SubsetFace> {
  const choice = chooseFace(request);
  let font: Uint8Array;
  if (choice.remote !== undefined) {
    if (remote === undefined) throw new Error(`${request.family} needs a remote font source`);
    font = await remote.get(choice.remote);
  } else font = await readFontFile(fonts, choice.path, choice.sha256);
  return { ...choice, bytes: await subsetFont(font, { text, axes: choice.axes }) };
}
