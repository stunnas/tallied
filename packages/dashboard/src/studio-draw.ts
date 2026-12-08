// How the Card studio draws: each card by render-cards, from the data file, the look file's settings and the chosen
// look, with the fonts and logos fetched from the site (studio-fonts.ts, studio-logos.ts), into an image the page makes
// itself from a blob: URL, so its SVG never joins the page. The stage's card is drawn on every change; the filmstrip's
// cards follow, one at a time and only once the stage's card is drawn, and a change drops any not drawn yet.
import { type DataFile, dataFileLanguages, type LookFile } from "@tallied/core";
import { type CardLook, type CardWidth, renderCard } from "@tallied/render-cards";
import { type CardLookChoice, cardLookFor, cardSpecFor, type DrawnCardName } from "@tallied/render-cards/spec";
import { useEffect, useMemo, useRef, useState } from "react";
import { here } from "./site.ts";
import { fontFiles } from "./studio-fonts.ts";
import { logoFiles, logoSource } from "./studio-logos.ts";

const FONTS = fontFiles(here());
const LOGOS = logoSource(here(), logoFiles());

/** A drawn card: its image, alt text, size in px, and whether some of its text is in the reader's own fonts. */
export interface Drawn {
  readonly url: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly readerFonts: boolean;
}

/** The look a card is drawn in: the look file's settings with the studio's choices, at `width`, with the logos given. */
const lookOf = (look: LookFile, width: CardWidth, choice: CardLookChoice, logos: CardLook["logos"]): CardLook => ({
  ...cardLookFor(look.cards, width, choice),
  ...(logos === undefined ? {} : { logos }),
});

/**
 * Draws `card`. Asks for the logos of every language the data file names on every draw: LOGOS fetches each once, and
 * fetches a failed one again.
 */
export async function draw(
  card: DrawnCardName,
  file: DataFile,
  look: LookFile,
  width: CardWidth,
  choice: CardLookChoice,
  languages: ReadonlySet<string>,
): Promise<Drawn> {
  const logos = await LOGOS(languages);
  const drawn = await renderCard(cardSpecFor(card, file, look, look.login, lookOf(look, width, choice, logos)), FONTS);
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  return { url, alt: drawn.alt, width: drawn.width, height: drawn.height, readerFonts: drawn.readerFonts };
}

/** The languages the data file names, worked out once per file. */
export const useLanguages = (file: DataFile) => useMemo(() => dataFileLanguages(file), [file]);

/**
 * The filmstrip's cards, each drawn wide in the chosen look once `ready` (the stage's card is drawn), one at a time.
 * A new look or file starts again; each card keeps its last image until the new one is drawn, which is when the old
 * one is let go, and every image is let go when the studio closes.
 */
export function useThumbnails(
  cards: readonly DrawnCardName[],
  file: DataFile,
  look: LookFile,
  choice: Required<CardLookChoice>,
  ready: boolean,
): ReadonlyMap<DrawnCardName, string> {
  const languages = useLanguages(file);
  const [thumbs, setThumbs] = useState<ReadonlyMap<DrawnCardName, string>>(new Map());
  const shown = useRef(new Map<DrawnCardName, string>());
  const { layout, preset, mode, languageMarks } = choice;
  const key = cards.join(",");
  useEffect(() => {
    if (!ready) return;
    let current = true;
    (async () => {
      for (const card of key.split(",") as DrawnCardName[]) {
        if (!current) return;
        try {
          const drawn = await draw(card, file, look, "wide", { layout, preset, mode, languageMarks }, languages);
          if (!current) return URL.revokeObjectURL(drawn.url);
          const old = shown.current.get(card);
          shown.current.set(card, drawn.url);
          setThumbs(new Map(shown.current));
          if (old !== undefined) URL.revokeObjectURL(old);
        } catch (error) {
          // A card that can't be drawn keeps its last image or an empty frame; the stage says why when it's chosen.
          console.error(error);
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [key, file, look, layout, preset, mode, languageMarks, languages, ready]);
  useEffect(
    () => () => {
      for (const url of shown.current.values()) URL.revokeObjectURL(url);
    },
    [],
  );
  return thumbs;
}
