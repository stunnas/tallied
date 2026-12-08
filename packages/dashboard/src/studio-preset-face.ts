// The chosen preset's display face, for its name on the wheel: the same file the studio draws the card with (fetched
// once from the site, studio-fonts.ts, and checked against its SHA-256), added to the page as a FontFace from its bytes.
// It's fetched only once the choice has settled (the stage has drawn it), so stepping quickly through presets fetches
// no face on the way, as the stage fetches no card fonts on the way.
// Only the chosen name takes it; the rest, the All presets menu and what a screen reader hears stay in the page's own
// faces. A face that can't be loaded, or one Tallied doesn't ship (a remote font), leaves the name in the page's face.
import { chooseFace, faceFamilies, type Preset, readFontFile, STYLES } from "@tallied/render-cards";
import { useEffect, useState } from "react";
import { FONTS } from "./studio-draw.ts";

const loaded = new Map<Preset, Promise<string | undefined>>();

function load(preset: Preset): Promise<string | undefined> {
  const was = loaded.get(preset);
  if (was !== undefined) return was;
  const loading = (async () => {
    const choice = chooseFace({ family: faceFamilies(preset).display, weight: STYLES.heading.weight });
    if (choice.remote !== undefined || choice.sha256 === undefined) return undefined;
    const bytes = await readFontFile(FONTS, choice.path, choice.sha256);
    const family = `tallied preset ${preset}`;
    const face = new FontFace(family, new Uint8Array(bytes), { weight: String(choice.weight), display: "swap" });
    document.fonts.add(await face.load());
    return family;
  })().catch((error: unknown) => {
    loaded.delete(preset);
    console.warn(error);
    return undefined;
  });
  loaded.set(preset, loading);
  return loading;
}

/**
 * The CSS family of `preset`'s display face once `settled` and it's loaded, and undefined until then or if it can't be.
 */
export function usePresetFace(preset: Preset, settled: boolean): string | undefined {
  const [face, setFace] = useState<{ preset: Preset; family: string | undefined }>();
  useEffect(() => {
    if (!settled) return;
    let current = true;
    void load(preset).then((family) => {
      if (current) setFace({ preset, family });
    });
    return () => {
      current = false;
    };
  }, [preset, settled]);
  return face?.preset === preset ? face.family : undefined;
}
