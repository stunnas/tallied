// The Card studio: your cards drawn in the browser by Tallied's own renderer, from the deployed tallied.json and the
// card settings the run drew with (cards/look.json), in any layout, preset, mode, width and language marks. app.tsx
// loads this file only when the studio opens, so the renderer and HarfBuzz stay out of the Overview's script.
//
// The stage: the layouts as large words, the card at its real size (smaller only where the screen is), its size, the
// toggles and the Copy buttons; on a roomy screen the preset column beside it, and elsewhere a preset button; below,
// the filmstrip of every card. The glow behind the page takes the chosen preset's colors. A drawn card is shown as an
// image from a blob: URL the page makes itself (studio-draw.ts), so its SVG never joins the page; the last one stays
// shown while the next draws. The studio gives the renderer no downloaded fonts for other scripts, and its cards need
// none: they show names in ASCII (Linguist's language names, GitHub's repo names and logins) and Tallied's own words
// and signs (such as ·, — and the ™ some logos ask for), which every preset's faces draw (render-cards'
// card/fonts.test.ts checks each). Group labels, which may be in any script, are on scoped cards only, which the
// studio doesn't draw.
import { CARD_MODES, CARD_NAMES, type DataFile, type LookFile } from "@tallied/core";
import { CARD_WIDTHS, type CardLook, type CardWidth } from "@tallied/render-cards";
import type { DrawnCardName } from "@tallied/render-cards/spec";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LABEL } from "./classes.ts";
import { cardUrl, here } from "./site.ts";
import { BACKDROP_NAMES, BACKDROPS, type Backdrop, StudioBackdrop } from "./studio-backdrop.tsx";
import { LayoutWords, Toggles } from "./studio-controls.tsx";
import { settingsFor, snippetFor } from "./studio-copy.ts";
import { CopyButtons } from "./studio-copy-buttons.tsx";
import { useLanguages, useStageCard, useThumbnails } from "./studio-draw.ts";
import { Filmstrip } from "./studio-filmstrip.tsx";
import { nameOf, presetRow } from "./studio-presets.ts";
import { PresetColumn, PresetPicker } from "./studio-presets-column.tsx";

/** Whether `query` matches, following changes. */
function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const follow = () => setMatches(list.matches);
    list.addEventListener("change", follow);
    return () => list.removeEventListener("change", follow);
  }, [query]);
  return matches;
}

export default function Studio({
  file,
  look,
  focusHeading,
}: {
  readonly file: DataFile;
  readonly look: LookFile;
  /** Whether to move focus to the heading when the studio opens, as it does when the reader comes from the Overview. */
  readonly focusHeading: boolean;
}) {
  const cards: readonly DrawnCardName[] = [...CARD_NAMES, ...(file.settings.splitCard ? (["split"] as const) : [])];
  const [card, setCard] = useState<DrawnCardName>("profile");
  const [layout, setLayout] = useState<CardLook["layout"]>(look.cards.layout);
  const [preset, setPreset] = useState<CardLook["preset"]>(look.cards.preset);
  const [mode, setMode] = useState<CardLook["mode"]>(look.cards.mode);
  const [languageMarks, setMarks] = useState(look.cards.languageMarks);
  const [backdrop, setBackdrop] = useState<Backdrop>("glow");
  // A phone starts at the narrow card, as the Overview shows it there.
  const [width, setWidth] = useState<CardWidth>(() => (matchMedia(NARROW_MEDIA).matches ? "narrow" : "wide"));
  const [shownWidth, setShownWidth] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const scheme = useMedia("(prefers-color-scheme: light)") ? "light" : "dark";
  const roomy = useMedia(ROOMY_MEDIA);
  const languages = useLanguages(file);
  const choice = useMemo(() => ({ layout, preset, mode, languageMarks }), [layout, preset, mode, languageMarks]);
  const { shown, status, settled } = useStageCard({ card, width, choice, file, look, languages });
  const thumbs = useThumbnails(cards, file, look, choice, settled);

  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);

  // The page's glow takes the chosen preset's accent and play color, in the page's color scheme, until the studio closes.
  useEffect(() => {
    const row = presetRow(preset, scheme);
    const root = document.documentElement.style;
    root.setProperty("--stage-accent", row.accent);
    root.setProperty("--stage-play", row.play);
    return () => {
      root.removeProperty("--stage-accent");
      root.removeProperty("--stage-play");
    };
  }, [preset, scheme]);

  // How wide the card is shown, for the line above it: its own width, or the stage's where that's narrower.
  const measure = useCallback((img: HTMLImageElement | null) => {
    if (img === null) return;
    const observer = new ResizeObserver(() => setShownWidth(Math.round(img.getBoundingClientRect().width)));
    observer.observe(img);
    return () => observer.disconnect();
  }, []);

  const where = width === "wide" ? "In a profile README" : "Narrow card";
  const scale =
    shown === undefined || shownWidth === 0 || shownWidth >= shown.width ? "shown 1:1" : `shown at ${shownWidth}`;
  const settings = settingsFor(look.cards, choice);
  const presets = { preset, scheme, onChange: setPreset } as const;

  return (
    <section aria-labelledby="studio-heading" className="flex flex-col gap-6 studio-fit:min-h-0 studio-fit:flex-1">
      <h1 id="studio-heading" ref={heading} tabIndex={-1} className="sr-only">
        Card studio
      </h1>
      <div className="flex flex-col gap-7 roomy:flex-row studio-fit:min-h-0 studio-fit:flex-1">
        <div className="flex min-w-0 flex-1 flex-col gap-5 studio-fit:min-h-0">
          <LayoutWords value={layout} onChange={setLayout} />
          <div className={`flex justify-between gap-4 ${LABEL}`}>
            <span>
              {where} · {scale}
            </span>
            {shown === undefined ? null : (
              <span>
                {shown.width} × {shown.height}
              </span>
            )}
          </div>
          {status === "failed" ? (
            <p className="type-body text-text">
              This card couldn't be drawn here. The card your run publishes isn't affected.
            </p>
          ) : shown === undefined ? (
            <p className="min-h-touch type-label-mono text-muted">Drawing the card</p>
          ) : (
            // Where the studio fits the window, the card has the height the rest leaves, so the controls below stay put
            // whatever the card; it shrinks only if that's too little.
            <div className="flex studio-fit:min-h-0 studio-fit:flex-1">
              <img
                ref={measure}
                src={shown.url}
                alt={shown.alt}
                width={shown.width}
                height={shown.height}
                className="h-auto max-w-full self-start studio-fit:max-h-full studio-fit:w-auto"
              />
            </div>
          )}
          {roomy ? null : <PresetPicker {...presets} />}
          {/* Under the card, in the same place for every card: the toggles, then the Copy buttons at the right, Copy
              snippet last so it never moves. Copy is usable only once the card shown is the one chosen, so the snippet's
              address and alt text are the same card's; it's shown meanwhile, so nothing moves while a card draws. */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <Toggles label="Mode" value={mode} options={CARD_MODES} onChange={setMode} />
              <Toggles label="Width" value={width} options={CARD_WIDTHS} onChange={setWidth} />
              <Toggles
                label="Languages"
                name="Language marks"
                value={languageMarks}
                options={["logo", "square"] as const}
                labelOf={(mark) => (mark === "logo" ? "Logos" : "Squares")}
                onChange={setMarks}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className={`flex items-center gap-3 ${LABEL}`}>
                Background
                <select
                  value={backdrop}
                  onChange={(event) => setBackdrop(event.target.value as Backdrop)}
                  className="glass h-touch cursor-pointer rounded-full px-4 type-label normal-case text-text wide:h-tab"
                >
                  {BACKDROPS.map((option) => (
                    <option key={option} value={option}>
                      {BACKDROP_NAMES[option]}
                    </option>
                  ))}
                </select>
              </label>
              {shown === undefined ? (
                <div className="h-touch" />
              ) : (
                <CopyButtons
                  key={`${card} ${width} ${settings ?? ""}`}
                  ready={status === "drawn"}
                  snippet={snippetFor(cardUrl(here(), card, width).href, shown.alt)}
                  {...(settings === undefined ? {} : { settings })}
                />
              )}
            </div>
          </div>
        </div>
        {roomy ? (
          <div className="shrink-0 roomy:w-presets studio-fit:min-h-0">
            <PresetColumn {...presets} />
          </div>
        ) : null}
      </div>
      <Filmstrip cards={cards} card={card} thumbs={thumbs} onChange={setCard} />
      <StudioBackdrop backdrop={backdrop} preset={preset} scheme={scheme} />
      {/* Only this short status is announced; the card's own alt text is read from the image. */}
      <p aria-live="polite" className="sr-only">
        {status === "drawing"
          ? "Drawing the card"
          : status === "failed"
            ? "This card couldn't be drawn here."
            : `${CARD_TITLES[card]} · ${nameOf(layout)} layout · ${nameOf(preset)} · ${nameOf(mode)} · ${nameOf(width)} · ${
                languageMarks === "logo" ? "Logos" : "Squares"
              }`}
      </p>
    </section>
  );
}
