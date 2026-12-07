// The Card studio: your cards drawn in the browser by Tallied's own renderer, from the deployed tallied.json and the
// card settings the run drew with (cards/look.json), in any layout, preset, mode and width. app.tsx loads this file
// only when the studio opens, so the renderer, HarfBuzz and the language logos stay out of the Overview's script.
//
// This first step draws one card at a time with plain pickers; the stage, the preset scroller and the snippet come
// next. A drawn card is shown as an image from a blob: URL the page makes itself, so its SVG never joins the page.
// Characters no preset face covers (Chinese, Japanese, Korean, Arabic, Hebrew, emoji) are drawn in the reader's own
// fonts: the run's cards use downloaded fonts for them, so those lines can differ a little here.
import { CARD_LAYOUTS, CARD_MODES, CARD_PRESETS, type DataFile, type LookFile } from "@tallied/core";
import { type CardLook, renderCard } from "@tallied/render-cards";
import { cardSpecFor, type DrawnCardName } from "@tallied/render-cards/spec";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { useEffect, useState } from "react";
import { here } from "./site.ts";
import { fontFiles } from "./studio-fonts.ts";

const FONTS = fontFiles(here());

/** A preset's or layout's name as the studio shows it: deep-sea → Deep sea. */
const nameOf = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replace("-", " ");

type Drawn =
  | { readonly state: "drawing" }
  | { readonly state: "drawn"; readonly url: string; readonly alt: string; readonly width: number }
  | { readonly state: "failed" };

/** Draws `card` in `look` from `file` with `settings`, as an image the page made itself. */
async function draw(card: DrawnCardName, file: DataFile, settings: LookFile, look: CardLook): Promise<Drawn> {
  const spec = cardSpecFor(card, file, settings, settings.login, look);
  const drawn = await renderCard(spec, FONTS);
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  return { state: "drawn", url, alt: drawn.alt, width: look.width === "wide" ? 830 : 410 };
}

function Picker<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
}) {
  return (
    <label className="flex flex-col gap-2 type-label-mono uppercase text-muted">
      {label}
      <select
        className="glass min-h-touch rounded-md px-4 type-body normal-case text-text"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {nameOf(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Studio({ file, look }: { readonly file: DataFile; readonly look: LookFile }) {
  const cards: DrawnCardName[] = [
    "profile",
    "languages",
    "activity",
    "rhythm",
    "pull-requests",
    "commit-style",
    "projects",
    ...(file.settings.splitCard ? (["split"] as const) : []),
  ];
  const [card, setCard] = useState<DrawnCardName>("profile");
  const [layout, setLayout] = useState<CardLook["layout"]>(look.cards.layout);
  const [preset, setPreset] = useState<CardLook["preset"]>(look.cards.preset);
  const [mode, setMode] = useState<CardLook["mode"]>(look.cards.mode);
  const [width, setWidth] = useState<CardLook["width"]>("wide");
  const [drawn, setDrawn] = useState<Drawn>({ state: "drawing" });

  useEffect(() => {
    let current = true;
    setDrawn({ state: "drawing" });
    const cardLook: CardLook = {
      layout,
      preset,
      mode,
      width,
      languageMarks: look.cards.languageMarks,
      languageLogos: look.cards.languageLogos,
      ...(look.cards.languageColors === undefined ? {} : { languageColors: look.cards.languageColors }),
    };
    draw(card, file, look, cardLook)
      .catch((error: unknown): Drawn => {
        console.error(error);
        return { state: "failed" };
      })
      .then((next) => {
        if (current) setDrawn(next);
        else if (next.state === "drawn") URL.revokeObjectURL(next.url);
      });
    return () => {
      current = false;
    };
  }, [card, layout, preset, mode, width, file, look]);

  // The previous drawing's image is let go once a new one replaces it.
  useEffect(() => () => (drawn.state === "drawn" ? URL.revokeObjectURL(drawn.url) : undefined), [drawn]);

  return (
    <section aria-labelledby="studio-heading" className="flex flex-col gap-5">
      <h1 id="studio-heading" className="type-heading">
        Card studio
      </h1>
      <div className="grid gap-4 wide:grid-cols-5">
        <Picker label="Card" value={card} options={cards} onChange={setCard} />
        <Picker label="Layout" value={layout} options={CARD_LAYOUTS} onChange={setLayout} />
        <Picker label="Preset" value={preset} options={CARD_PRESETS} onChange={setPreset} />
        <Picker label="Mode" value={mode} options={CARD_MODES} onChange={setMode} />
        <Picker label="Width" value={width} options={["wide", "narrow"] as const} onChange={setWidth} />
      </div>
      <p className="type-label-mono text-muted">
        {CARD_TITLES[card]} · {nameOf(layout)} layout · {nameOf(preset)} · {nameOf(mode)} · {nameOf(width)}
      </p>
      <div aria-live="polite" className="min-h-touch">
        {drawn.state === "drawing" ? (
          <p className="type-label-mono text-muted">Drawing the card</p>
        ) : drawn.state === "failed" ? (
          <p role="alert">This card couldn't be drawn here. The card your run publishes isn't affected.</p>
        ) : (
          <img src={drawn.url} alt={drawn.alt} width={drawn.width} className="h-auto max-w-full" />
        )}
      </div>
    </section>
  );
}
