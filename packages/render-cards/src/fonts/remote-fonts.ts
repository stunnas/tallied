// The fonts for other scripts (Arabic, Hebrew, Chinese, Japanese, Korean and emoji): which ones there are, what each
// covers and where a card's text gets them from. fonts/remote.json (scripts/remote-fonts.ts) lists them in fallback
// order with what each covers beyond the ones before it, pinned at a google/fonts commit. Downloading them is the run's
// alone (remote.ts); this file uses nothing from Node, so the renderer it feeds also runs in a browser (the Card
// studio), which gives it no remote fonts: the cards it draws need none.

import manifest from "../../fonts/remote.json";

/** A variation axis's [min, default, max]. */
export type Range = readonly [min: number, defaultValue: number, max: number];

export interface RemoteFont {
  readonly family: string;
  readonly folder: string;
  readonly file: string;
  readonly size: number;
  readonly sha256: string;
  /** The ID google/fonts' tree gives the file, to compare a download with by hand; not checked at run time. */
  readonly gitBlob: string;
  readonly axes: Readonly<Record<string, Range>>;
  /** The code points it covers that no font before it covers, as [first, last] ranges in order. */
  readonly covers: readonly (readonly [number, number])[];
}

/** The google/fonts commit every remote font is pinned at. */
export const REMOTE_COMMIT: string = manifest.source.commit;

/** The remote fonts, in fallback order. */
export const REMOTE_FONTS = manifest.fonts as unknown as readonly RemoteFont[];

const BY_FAMILY = new Map(REMOTE_FONTS.map((font) => [font.family, font]));

export function remoteFont(family: string): RemoteFont | undefined {
  return BY_FAMILY.get(family);
}

/** The first remote font that covers `codePoint`, or undefined when none does. */
export function remoteFor(codePoint: number): RemoteFont | undefined {
  for (const font of REMOTE_FONTS) {
    let low = 0;
    let high = font.covers.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const range = font.covers[mid];
      if (range === undefined) break;
      if (codePoint < range[0]) high = mid - 1;
      else if (codePoint > range[1]) low = mid + 1;
      else return font;
    }
  }
  return undefined;
}

/** Where a run gets a remote font's bytes. Tests stand in their own. */
export interface RemoteSource {
  get(font: RemoteFont): Promise<Uint8Array>;
}
