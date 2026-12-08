// The Card studio: your cards drawn in the browser by Tallied's own renderer, from the deployed tallied.json and the
// card settings the run drew with (cards/look.json), in any layout, preset, mode and width. app.tsx loads this file
// only when the studio opens, so the renderer and HarfBuzz stay out of the Overview's script.
//
// This first step draws one card at a time with plain pickers; the stage, the preset scroller and the snippet come
// next. A drawn card is shown as an image from a blob: URL the page makes itself, so its SVG never joins the page; the
// last one stays shown while the next draws. The language logos aren't in any script: each draw asks for those of every
// language the data file names (studio-logos.ts fetches each once) and gives them to the renderer in the card's look.
// Characters no preset face covers (Chinese, Japanese, Korean, Arabic, Hebrew, emoji) are drawn in the reader's own
// fonts: the run's cards use downloaded fonts for them, so those lines can differ a little here.
import {
  CARD_LAYOUTS,
  CARD_MODES,
  CARD_NAMES,
  CARD_PRESETS,
  type DataFile,
  dataFileLanguages,
  type LookFile,
} from "@tallied/core";
import { CARD_WIDTHS, type CardLook, type CardWidth, renderCard } from "@tallied/render-cards";
import { cardLookFor, cardSpecFor, type DrawnCardName } from "@tallied/render-cards/spec";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { useEffect, useMemo, useRef, useState } from "react";
import { LABEL } from "./classes.ts";
import { here } from "./site.ts";
import { fontFiles } from "./studio-fonts.ts";
import { logoFiles, logoSource } from "./studio-logos.ts";

const FONTS = fontFiles(here());
const LOGOS = logoSource(here(), logoFiles());

/** An id as the studio shows it: deep-sea → Deep sea. */
const nameOf = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ");

interface Card {
  readonly url: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

/** Draws `card` in `look` from `file` with `settings`, as an image the page made itself. */
async function draw(card: DrawnCardName, file: DataFile, settings: LookFile, look: CardLook): Promise<Card> {
  const drawn = await renderCard(cardSpecFor(card, file, settings, settings.login, look), FONTS);
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  return { url, alt: drawn.alt, width: drawn.width, height: drawn.height };
}

function Picker<T extends string>({
  label,
  value,
  options,
  onChange,
  labelOf = nameOf,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
  readonly labelOf?: (option: T) => string;
}) {
  return (
    <label className={`flex flex-col gap-2 ${LABEL}`}>
      {label}
      <select
        className="glass min-h-touch rounded-md px-4 type-body normal-case text-text"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labelOf(option)}
          </option>
        ))}
      </select>
    </label>
  );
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
  // A phone starts at the narrow card, as the Overview shows it there.
  const [width, setWidth] = useState<CardWidth>(() => (matchMedia(NARROW_MEDIA).matches ? "narrow" : "wide"));
  const [shown, setShown] = useState<Card | undefined>(undefined);
  const [status, setStatus] = useState<"drawing" | "drawn" | "failed">("drawing");
  const heading = useRef<HTMLHeadingElement>(null);
  const languages = useMemo(() => dataFileLanguages(file), [file]);

  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);

  useEffect(() => {
    let current = true;
    setStatus("drawing");
    // Asked for on every draw: LOGOS fetches each logo once for the page's life, and fetches a failed one again here.
    LOGOS(languages)
      .then((fetched) =>
        draw(card, file, look, { ...cardLookFor(look.cards, width, { layout, preset, mode }), logos: fetched }),
      )
      .then(
        (next) => {
          if (!current) return URL.revokeObjectURL(next.url);
          setShown(next);
          setStatus("drawn");
        },
        (error: unknown) => {
          console.error(error);
          if (current) {
            setShown(undefined);
            setStatus("failed");
          }
        },
      );
    return () => {
      current = false;
    };
  }, [card, layout, preset, mode, width, file, look, languages]);

  // The previous drawing's image is let go once a new one replaces it.
  useEffect(() => () => (shown === undefined ? undefined : URL.revokeObjectURL(shown.url)), [shown]);

  return (
    <section aria-labelledby="studio-heading" className="flex flex-col gap-5">
      <h1 id="studio-heading" ref={heading} tabIndex={-1} className="type-heading">
        Card studio
      </h1>
      <div className="grid gap-4 wide:grid-cols-5">
        <Picker label="Card" value={card} options={cards} onChange={setCard} labelOf={(c) => CARD_TITLES[c]} />
        <Picker label="Layout" value={layout} options={CARD_LAYOUTS} onChange={setLayout} />
        <Picker label="Preset" value={preset} options={CARD_PRESETS} onChange={setPreset} />
        <Picker label="Mode" value={mode} options={CARD_MODES} onChange={setMode} />
        <Picker label="Width" value={width} options={CARD_WIDTHS} onChange={setWidth} />
      </div>
      {/* Only this short status is announced; the card's own alt text is read from the image. */}
      <p aria-live="polite" className={status === "failed" ? "type-body text-text" : "type-label-mono text-muted"}>
        {status === "drawing"
          ? "Drawing the card"
          : status === "failed"
            ? "This card couldn't be drawn here. The card your run publishes isn't affected."
            : `${CARD_TITLES[card]} · ${nameOf(layout)} layout · ${nameOf(preset)} · ${nameOf(mode)} · ${nameOf(width)}`}
      </p>
      {shown === undefined ? null : (
        <img src={shown.url} alt={shown.alt} width={shown.width} height={shown.height} className="h-auto max-w-full" />
      )}
    </section>
  );
}
