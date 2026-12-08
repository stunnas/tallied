// How the Card studio draws: each card by render-cards, from the data file, the look file's settings and the chosen
// look, with the fonts and logos fetched from the site (studio-fonts.ts, studio-logos.ts), into an image the page makes
// itself from a blob: URL, so its SVG never joins the page. The stage's card is drawn one at a time, the latest choice
// next (useStageCard); the filmstrip's cards follow, one at a time, once the stage has settled on the current choice,
// and only those not yet drawn in this look (useThumbnails).
import { type DataFile, dataFileLanguages, type LookFile } from "@tallied/core";
import { type CardLook, type CardWidth, renderCard } from "@tallied/render-cards";
import { type CardLookChoice, cardLookFor, cardSpecFor, type DrawnCardName } from "@tallied/render-cards/spec";
import { useEffect, useMemo, useRef, useState } from "react";
import { here } from "./site.ts";
import { fontFiles } from "./studio-fonts.ts";
import { logoFiles, logoSource } from "./studio-logos.ts";

export const FONTS = fontFiles(here());
const LOGOS = logoSource(here(), logoFiles());

/** A drawn card: its image, alt text and size in px. */
export interface Drawn {
  readonly url: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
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
  return { url, alt: drawn.alt, width: drawn.width, height: drawn.height };
}

/** The languages the data file names, worked out once per file. */
export const useLanguages = (file: DataFile) => useMemo(() => dataFileLanguages(file), [file]);

type Status = "drawing" | "drawn" | "failed";

interface StageRequest {
  readonly card: DrawnCardName;
  readonly width: CardWidth;
  readonly choice: CardLookChoice;
  readonly file: DataFile;
  readonly look: LookFile;
  readonly languages: ReadonlySet<string>;
}

/**
 * The stage's card, drawn one at a time: while a drawing runs, a new choice only replaces the one waiting, and when
 * the drawing ends only the latest choice is drawn next, so stepping quickly through the presets draws (and fetches
 * fonts for) where it stops, not every preset on the way. A drawing no longer wanted is let go; so is the shown one
 * once a new one replaces it, or when the studio closes.
 */
export function useStageCard(request: StageRequest): {
  readonly shown: Drawn | undefined;
  readonly status: Status;
  /** Whether the stage has finished with the current choice, drawn or failed: worked out in the render itself. */
  readonly settled: boolean;
} {
  const [shown, setShown] = useState<Drawn | undefined>(undefined);
  const [status, setStatus] = useState<Status>("drawing");
  // The choice the last finished drawing was for, drawn or failed.
  const [doneFor, setDoneFor] = useState<StageRequest | undefined>(undefined);
  const wanted = useRef<StageRequest>(request);
  const busy = useRef(false);
  const open = useRef(true);
  // Open again on a remount (as React's StrictMode does in development), closed when the studio closes.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const { card, width, choice, file, look, languages } = request;
  useEffect(() => {
    wanted.current = { card, width, choice, file, look, languages };
    setStatus("drawing");
    if (busy.current) return;
    busy.current = true;
    (async () => {
      for (;;) {
        const next = wanted.current;
        let drawn: Drawn | undefined;
        try {
          drawn = await draw(next.card, next.file, next.look, next.width, next.choice, next.languages);
        } catch (error) {
          // A failed drawing already passed over isn't reported: the newer choice is drawn next.
          if (open.current && wanted.current === next) {
            console.error(error);
            setShown(undefined);
            setStatus("failed");
            setDoneFor(next);
          }
        }
        if (!open.current || wanted.current !== next) {
          if (drawn !== undefined) URL.revokeObjectURL(drawn.url);
          if (open.current) continue;
        } else if (drawn !== undefined) {
          setShown(drawn);
          setStatus("drawn");
          setDoneFor(next);
        }
        break;
      }
      busy.current = false;
    })();
  }, [card, width, choice, file, look, languages]);
  // The previous drawing's image is let go once a new one replaces it.
  useEffect(() => () => (shown === undefined ? undefined : URL.revokeObjectURL(shown.url)), [shown]);
  // Settled only for the very choice this render asks for, so a new choice reads as unsettled at once, before the
  // effect above has marked it drawing.
  const settled =
    doneFor !== undefined &&
    doneFor.card === card &&
    doneFor.width === width &&
    doneFor.file === file &&
    doneFor.look === look &&
    doneFor.languages === languages &&
    doneFor.choice.layout === choice.layout &&
    doneFor.choice.preset === choice.preset &&
    doneFor.choice.mode === choice.mode &&
    doneFor.choice.languageMarks === choice.languageMarks;
  return { shown, status, settled };
}

/**
 * The filmstrip's cards, each drawn wide in the chosen look once `ready` (the stage has settled), one at a time.
 * Only cards not yet drawn in this look and file are drawn, so choosing another card or width redraws none; a new
 * look starts again, and each card keeps its last image until the new one is shown, when the old one is let go. Every
 * image is let go when the studio closes.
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
  const shown = useRef(new Map<DrawnCardName, { readonly url: string; readonly drawnIn: string }>());
  const replaced = useRef<string[]>([]);
  const source = useRef({ file, look });
  const { layout, preset, mode, languageMarks } = choice;
  const key = cards.join(",");
  useEffect(() => {
    if (!ready) return;
    // A new data file or look file makes every image stale.
    if (source.current.file !== file || source.current.look !== look) {
      source.current = { file, look };
      for (const entry of shown.current.values()) replaced.current.push(entry.url);
      shown.current.clear();
    }
    const drawnIn = `${layout} ${preset} ${mode} ${languageMarks}`;
    const stale = (key.split(",") as DrawnCardName[]).filter((card) => shown.current.get(card)?.drawnIn !== drawnIn);
    if (stale.length === 0) return;
    let current = true;
    (async () => {
      for (const card of stale) {
        if (!current) return;
        try {
          const drawn = await draw(card, file, look, "wide", { layout, preset, mode, languageMarks }, languages);
          if (!current) return URL.revokeObjectURL(drawn.url);
          const old = shown.current.get(card);
          if (old !== undefined) replaced.current.push(old.url);
          shown.current.set(card, { url: drawn.url, drawnIn });
          setThumbs(new Map([...shown.current].map(([name, entry]) => [name, entry.url])));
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
  // Replaced images are let go once the new ones are shown: after each commit of a new set of thumbnails.
  // biome-ignore lint/correctness/useExhaustiveDependencies: thumbs is when this runs, not something it reads
  useEffect(() => {
    for (const url of replaced.current.splice(0)) URL.revokeObjectURL(url);
  }, [thumbs]);
  useEffect(
    () => () => {
      for (const entry of shown.current.values()) URL.revokeObjectURL(entry.url);
      for (const url of replaced.current.splice(0)) URL.revokeObjectURL(url);
      // A remount draws every card again, rather than showing images already let go.
      shown.current.clear();
      setThumbs(new Map());
    },
    [],
  );
  return thumbs;
}
