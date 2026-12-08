// An animated background behind the whole dashboard, filling the window, in the colors it's given (backdrops.ts' Tint:
// the Card studio's chosen preset's, else the published look's, else the page's) and the page's color scheme. app.tsx loads this file, backdrop.js, only while one is
// shown (CRT warp is the default; with the glow picked it isn't loaded), so app.js stays as it was. Shape waves is Tallied's own (backgrounds/shape-waves.tsx);
// CRT warp, Pixel blast and Faulty terminal are React Bits' (backgrounds/react-bits/, under its license, used here as
// part of the dashboard). None reacts to clicks or follows the pointer, which belong to the page's controls; each
// draws only while the tab is visible, and each keeps still with reduced motion (app.tsx mounts it again when that
// setting changes, since some read it once). CRT warp and Shape waves draw at most BACKDROP_FPS frames a second; Pixel
// blast and Faulty terminal have no such setting and draw every refresh. The page color lies over them (backdrop-scrim in
// app.css), so text keeps its contrast; the page's glow steps aside meanwhile.
import { useEffect } from "react";
import type { Backdrop, Tint } from "./backdrops.ts";
import CRTWarp from "./backgrounds/react-bits/CRTWarp.tsx";
import FaultyTerminal from "./backgrounds/react-bits/FaultyTerminal.tsx";
import PixelBlast from "./backgrounds/react-bits/PixelBlast.tsx";
import ShapeWaves from "./backgrounds/shape-waves.tsx";

/** Names this file's chunk for the dashboard's build (scripts/bundle.ts), which gives it a fixed name. */
export const CHUNK = "tallied:backdrop";

export default function BackdropLayer({
  backdrop,
  tint,
  light,
}: {
  readonly backdrop: Exclude<Backdrop, "glow">;
  readonly tint: Tint;
  readonly light: boolean;
}) {
  // The page's glow steps aside while an animated background is there (app.css).
  useEffect(() => {
    document.documentElement.dataset.backdrop = backdrop;
    return () => {
      delete document.documentElement.dataset.backdrop;
    };
  }, [backdrop]);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      {backdrop === "shape-waves" ? (
        <ShapeWaves color={tint.accent} accent={tint.play} />
      ) : backdrop === "crt-warp" ? (
        <CRTWarp
          color={tint.accent}
          backgroundColor={tint.page}
          lightMode={light}
          changeOnClick={false}
          mouseReact={false}
          intro={false}
          fps={BACKDROP_FPS}
          dpr={1}
        />
      ) : backdrop === "pixel-blast" ? (
        <PixelBlast
          color={tint.accent}
          accentColor={tint.play}
          lightMode={light}
          enableRipples={false}
          hoverEffect="none"
          intro={false}
          dpr={1}
        />
      ) : (
        <FaultyTerminal
          tint={tint.accent}
          lightMode={light}
          clickEffect="none"
          mouseReact={false}
          mouseGlow={0}
          pageLoadAnimation={false}
          // Half resolution: its shader is the heaviest, and under the scrim the softer pattern looks the same, while a
          // computer drawing without a graphics chip keeps a usable page.
          dpr={0.5}
        />
      )}
      <div className="backdrop-scrim absolute inset-0" />
    </div>
  );
}
