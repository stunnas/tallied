// An animated background behind the whole dashboard, filling the window, in the colors it's given (the Card studio's
// chosen preset's, or the page's) and the page's color scheme. app.tsx loads this file, backdrop.js, only once the
// reader picks one, so the Overview's script stays as it was. Shape waves is Tallied's own (backgrounds/shape-waves.tsx);
// CRT warp, Pixel blast and Faulty terminal are React Bits' (backgrounds/react-bits/, under its license, used here as
// part of the dashboard). None reacts to clicks, which belong to the page's controls; each draws only while on screen
// and the tab is visible, and each keeps still with reduced motion. The page color lies over them (backdrop-scrim in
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
          intro={false}
          fps={30}
          dpr={1}
        />
      ) : backdrop === "pixel-blast" ? (
        <PixelBlast
          color={tint.accent}
          accentColor={tint.play}
          lightMode={light}
          enableRipples={false}
          intro={false}
          dpr={1}
        />
      ) : (
        <FaultyTerminal tint={tint.accent} lightMode={light} clickEffect="none" pageLoadAnimation={false} dpr={1} />
      )}
      <div className="backdrop-scrim absolute inset-0" />
    </div>
  );
}
