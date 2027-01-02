// The Card studio: your cards drawn in the browser by Tallied's own renderer, from the deployed tallied.json and the
// card settings the run drew with (cards/look.json), in any layout, preset, mode, width and language marks. app.tsx
// loads this file only when the studio opens, so the renderer and HarfBuzz stay out of the Overview's script.
//
// The stage: the layouts as large words, the card filling the stage at its own shape (larger or smaller than 1:1, with
// its scale and size above it and an info button), the toggles and the Copy button; on a roomy screen the preset
// column beside it, and elsewhere a preset button; below, the filmstrip of every card. The glow, or an animated
// background, takes the chosen preset's colors. A drawn card is shown as an
// image from a blob: URL the page makes itself (studio-draw.ts), so its SVG never joins the page; the last one stays
// shown while the next draws. The studio gives the renderer no downloaded fonts for other scripts, and its cards need
// none: they show names in ASCII (Linguist's language names, GitHub's repo names and logins) and Tallied's own words
// and signs (such as ·, — and the ™ some logos ask for), which every preset's faces draw (render-cards'
// card/fonts.test.ts checks each). Group labels, which may be in any script, are on scoped cards only, which the
// studio doesn't draw.
import { CARD_LANGUAGE_MARKS, CARD_MODES, CARD_NAMES, type DataFile, type LookFile } from "@tallied/core";
import { CARD_WIDTHS, type CardLook, type CardWidth } from "@tallied/render-cards";
import type { DrawnCardName } from "@tallied/render-cards/spec";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Tint } from "./backdrops.ts";
import { LABEL } from "./classes.ts";
import { useMedia } from "./media.ts";
import { cardUrl, here } from "./site.ts";
import { CardDetails } from "./studio-card-details.tsx";
import { LayoutWords, Toggles } from "./studio-controls.tsx";
import { settingsFor, snippetFor } from "./studio-copy.ts";
import { CopyButtons } from "./studio-copy-buttons.tsx";
import { useLanguages, useStageCard, useThumbnails } from "./studio-draw.ts";
import { Filmstrip } from "./studio-filmstrip.tsx";
import { marksName, nameOf, presetRow } from "./studio-presets.ts";
import { PresetColumn, PresetPicker } from "./studio-presets-column.tsx";
import { useScheme } from "./theme.ts";
import { ToastProvider } from "./ui/toast.tsx";

export default function Studio({
  file,
  look,
  focusHeading,
  onTint,
}: {
  readonly file: DataFile;
  readonly look: LookFile;
  /** Whether to move focus to the heading when the studio opens, as it does when the reader comes from the Overview. */
  readonly focusHeading: boolean;
  /** Gives the page's background the chosen preset's colors, and takes them back (undefined) when the studio closes. */
  readonly onTint: (tint: Tint | undefined) => void;
}) {
  const cards: readonly DrawnCardName[] = [...CARD_NAMES, ...(file.settings.splitCard ? (["split"] as const) : [])];
  const [card, setCard] = useState<DrawnCardName>("profile");
  const [layout, setLayout] = useState<CardLook["layout"]>(look.cards.layout);
  const [preset, setPreset] = useState<CardLook["preset"]>(look.cards.preset);
  const [mode, setMode] = useState<CardLook["mode"]>(look.cards.mode);
  const [languageMarks, setMarks] = useState(look.cards.languageMarks);
  // A phone starts at the narrow card, as the Overview shows it there.
  const [width, setWidth] = useState<CardWidth>(() => (matchMedia(NARROW_MEDIA).matches ? "narrow" : "wide"));
  // The card's box on the stage, which it's drawn in at its own shape.
  const [box, setBox] = useState({ width: 0, height: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const scheme = useScheme();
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
    onTint({ accent: row.accent, play: row.play, page: row.page });
    return () => {
      root.removeProperty("--stage-accent");
      root.removeProperty("--stage-play");
      onTint(undefined);
    };
  }, [preset, scheme, onTint]);

  // The card's box, for the line above it. Where the studio fits the window the card fills the stage's box, keeping its
  // shape (object-contain), so it's drawn as wide as the box or as its height allows; the box stays put from card to
  // card, so how wide each is drawn is worked out from its own shape below.
  const measure = useCallback((img: HTMLImageElement | null) => {
    if (img === null) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = img.getBoundingClientRect();
      setBox({ width, height });
    });
    observer.observe(img);
    return () => observer.disconnect();
  }, []);

  const where = width === "wide" ? "In a profile README" : "Narrow card";
  const shownWidth =
    shown === undefined ? 0 : Math.round(Math.min(box.width, (box.height * shown.width) / shown.height));
  // Its scale: 1:1, or the percent it's drawn at, larger where the stage has room and smaller where it hasn't.
  const scale =
    shown === undefined || shownWidth === 0 || Math.abs(shownWidth - shown.width) <= 1
      ? "shown 1:1"
      : `shown at ${Math.round((shownWidth / shown.width) * 100)}%`;
  const settings = settingsFor(look.cards, choice);
  // A look in words, for the info popover: the chosen one, and tallied.yml's, which the published image is drawn in.
  const lookOf = (l: Pick<CardLook, "layout" | "preset" | "mode" | "languageMarks">) =>
    `${nameOf(l.layout)} layout · ${nameOf(l.preset)} · ${nameOf(l.mode)} · ${marksName(l.languageMarks)}`;
  const published = lookOf(look.cards);
  const presets = { preset, scheme, onChange: setPreset } as const;
  const address = cardUrl(here(), card, width);
  const snippet = shown === undefined ? "" : snippetFor(address.href, shown.alt);

  return (
    <ToastProvider>
      <section aria-labelledby="studio-heading" className="flex flex-col gap-6 studio-fit:min-h-0 studio-fit:flex-1">
        <h1 id="studio-heading" ref={heading} tabIndex={-1} className="sr-only">
          Card studio
        </h1>
        <div className="flex flex-col gap-7 roomy:flex-row studio-fit:min-h-0 studio-fit:flex-1">
          <div className="flex min-w-0 flex-1 flex-col gap-5 studio-fit:min-h-0">
            <LayoutWords value={layout} onChange={setLayout} />
            <div className={`flex items-center justify-between gap-4 ${LABEL}`}>
              <span>
                {/* On a phone the width is the toggle's, so the line starts at the scale. */}
                <span className="hidden wide:inline">{where} · </span>
                {scale}
                {/* The snippet's image is always tallied.yml's look: say so when this one isn't it. */}
                {/* On a phone there's no room on this line: the info button carries it as a dot instead. */}
                {settings === undefined ? null : (
                  <span className="hidden text-text wide:inline"> · not published yet</span>
                )}
              </span>
              {shown === undefined ? null : (
                <span className="flex shrink-0 items-center gap-3 whitespace-nowrap">
                  {shown.width} × {shown.height}
                  <CardDetails
                    file={address.pathname.split("/").at(-1) ?? ""}
                    alt={shown.alt}
                    snippet={snippet}
                    look={lookOf(choice)}
                    {...(settings === undefined ? {} : { published })}
                  />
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
              // Where the studio fits the window, the card fills the space the rest leaves, keeping its shape, so the
              // controls below stay put whatever the card and the stage has no empty space to spare.
              <div className="flex studio-fit:min-h-0 studio-fit:flex-1">
                <img
                  ref={measure}
                  src={shown.url}
                  alt={shown.alt}
                  width={shown.width}
                  height={shown.height}
                  className="h-auto max-w-full self-start studio-fit:h-full studio-fit:w-full studio-fit:object-contain studio-fit:object-left-top"
                />
              </div>
            )}
            {roomy ? null : <PresetPicker {...presets} />}
            {/* Under the card, in the same place for every card: the toggles, then the Copy button at the row's end. Copy is
              usable only once the card shown is the one chosen, so the snippet's address and alt text are the same
              card's; it's there meanwhile, so nothing moves while a card draws. */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <Toggles label="Mode" value={mode} options={CARD_MODES} onChange={setMode} />
              <Toggles label="Width" value={width} options={CARD_WIDTHS} onChange={setWidth} />
              <Toggles
                label="Languages"
                name="Language marks"
                value={languageMarks}
                options={CARD_LANGUAGE_MARKS}
                labelOf={marksName}
                onChange={setMarks}
              />
              <div className="ml-auto">
                <CopyButtons
                  ready={shown !== undefined && settled && status === "drawn"}
                  snippet={snippet}
                  {...(settings === undefined ? {} : { settings, published })}
                />
              </div>
            </div>
          </div>
          {roomy ? (
            <div className="shrink-0 roomy:w-presets studio-fit:min-h-0">
              <PresetColumn {...presets} settled={settled} />
            </div>
          ) : null}
        </div>
        <Filmstrip cards={cards} card={card} thumbs={thumbs} onChange={setCard} />
        {/* Only this short status is announced; the card's own alt text is read from the image. */}
        <p aria-live="polite" className="sr-only">
          {status === "drawing"
            ? "Drawing the card"
            : status === "failed"
              ? "This card couldn't be drawn here."
              : `${CARD_TITLES[card]} · ${nameOf(layout)} layout · ${nameOf(preset)} · ${nameOf(mode)} · ${nameOf(width)} · ${marksName(languageMarks)}`}
        </p>
      </section>
    </ToastProvider>
  );
}

/** No choice of the studio's own: a preview draws the look it's given. */
const AS_GIVEN = {};

/**
 * One card drawn in `look`, as Settings' Cards section previews the draft's look: the same renderer as the stage, so
 * the preview is the card the run would draw with today's figures. It lives in this file so it rides in the studio's
 * chunk with the renderer, which Settings loads only when its Cards section opens.
 */
export function CardPreview({
  file,
  look,
  card,
}: {
  readonly file: DataFile;
  readonly look: LookFile;
  readonly card: DrawnCardName;
}) {
  const languages = useLanguages(file);
  const { shown, status } = useStageCard({ card, width: "narrow", choice: AS_GIVEN, file, look, languages });
  if (status === "failed")
    return <p className="type-caption text-muted">The preview couldn't be drawn. The Card studio shows every card.</p>;
  if (shown === undefined) return <p className="type-caption text-muted">Drawing the preview…</p>;
  return (
    <img
      src={shown.url}
      alt={shown.alt}
      width={shown.width}
      height={shown.height}
      aria-busy={status === "drawing"}
      className="block h-auto w-full max-w-card-narrow"
    />
  );
}
