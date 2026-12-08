// What lies behind the Card studio: the page's own glow, or an animated background the reader picks, filling the window
// behind everything, in the chosen preset's colors and the page's color scheme. Shape waves is Tallied's own
// (backgrounds/shape-waves.tsx); CRT warp, Pixel blast and Faulty terminal are React Bits' (backgrounds/react-bits/,
// under its license, used here as part of the dashboard). None reacts to clicks, which belong to the studio's controls;
// each draws only while on screen and the tab is visible, and each keeps still with reduced motion. The page color lies
// over them (backdrop-scrim in app.css), so the studio's text keeps its contrast; the glow steps aside meanwhile.
import type { Mode, Preset } from "@tallied/render-cards";
import { useEffect } from "react";
import CRTWarp from "./backgrounds/react-bits/CRTWarp.tsx";
import FaultyTerminal from "./backgrounds/react-bits/FaultyTerminal.tsx";
import PixelBlast from "./backgrounds/react-bits/PixelBlast.tsx";
import ShapeWaves from "./backgrounds/shape-waves.tsx";
import { presetRow } from "./studio-presets.ts";

/** The studio's backgrounds: the page's glow first, the default. */
export const BACKDROPS = ["glow", "shape-waves", "crt-warp", "pixel-blast", "faulty-terminal"] as const;
export type Backdrop = (typeof BACKDROPS)[number];

export const BACKDROP_NAMES: Readonly<Record<Backdrop, string>> = {
  glow: "Glow",
  "shape-waves": "Shape waves",
  "crt-warp": "CRT warp",
  "pixel-blast": "Pixel blast",
  "faulty-terminal": "Faulty terminal",
};

export function StudioBackdrop({
  backdrop,
  preset,
  scheme,
}: {
  readonly backdrop: Backdrop;
  readonly preset: Preset;
  readonly scheme: Mode;
}) {
  // The page's glow steps aside while an animated background is there (app.css).
  useEffect(() => {
    if (backdrop === "glow") return;
    document.documentElement.dataset.backdrop = backdrop;
    return () => {
      delete document.documentElement.dataset.backdrop;
    };
  }, [backdrop]);
  if (backdrop === "glow") return null;
  const row = presetRow(preset, scheme);
  const light = scheme === "light";
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      {backdrop === "shape-waves" ? (
        <ShapeWaves color={row.accent} accent={row.play} />
      ) : backdrop === "crt-warp" ? (
        <CRTWarp
          color={row.accent}
          backgroundColor={row.page}
          lightMode={light}
          changeOnClick={false}
          intro={false}
          fps={30}
          dpr={1}
        />
      ) : backdrop === "pixel-blast" ? (
        <PixelBlast
          color={row.accent}
          accentColor={row.play}
          lightMode={light}
          enableRipples={false}
          intro={false}
          dpr={1}
        />
      ) : (
        <FaultyTerminal tint={row.accent} lightMode={light} clickEffect="none" pageLoadAnimation={false} dpr={1} />
      )}
      <div className="backdrop-scrim absolute inset-0" />
    </div>
  );
}
