// The stat deck's Trophies tab: every trophy's tile as the run published it under cards/trophies/, earned or not,
// filtered by whether it's earned and by the card it belongs to, with how many are shown. A tile not yet earned is
// drawn mostly in gray, its level under it. Beside a pointer the grid scrolls in its own box, so the Overview stays one
// screen; on a phone the page scrolls.

import { TROPHY_CARDS, type TrophyCard } from "@tallied/core";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { useState } from "react";
import { pill } from "./pill.ts";
import { here, published, trophyUrl } from "./site.ts";
import type { TrophyEntry } from "./stats.ts";

const STATES = ["All", "Earned", "Not yet"] as const;
/** The card filter's first chip, which shows every card's trophies. */
const EVERY_CARD = "every";
/** The card filter's choices: every card, then each card trophies belong to. */
const CARD_CHOICES: readonly (TrophyCard | typeof EVERY_CARD)[] = [EVERY_CARD, ...TROPHY_CARDS];
const chip = (on: boolean) => pill(on, "px-4");
/** Each filter's own group: a row of its own on a phone, side by side beside a pointer. */
const GROUP = "flex min-w-0 basis-full flex-wrap items-center gap-2 wide:basis-auto";

export function TrophyPanel({
  entries,
  generatedAt,
}: {
  readonly entries: readonly TrophyEntry[];
  /** When the data file was made, which the tiles are asked for by (site.ts's published). */
  readonly generatedAt: string;
}) {
  const [state, setState] = useState<(typeof STATES)[number]>("All");
  const [card, setCard] = useState<TrophyCard | typeof EVERY_CARD>(EVERY_CARD);
  const earned = entries.filter((e) => e.earned).length;
  const counts = { All: entries.length, Earned: earned, "Not yet": entries.length - earned };
  const shown = entries.filter(
    (e) => (state === "All" || (state === "Earned") === e.earned) && (card === EVERY_CARD || e.card === card),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <fieldset className={GROUP}>
          <legend className="sr-only">Earned or not</legend>
          {STATES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === state}
              className={chip(s === state)}
              onClick={() => setState(s)}
            >
              {s} {counts[s]}
            </button>
          ))}
        </fieldset>
        <span aria-hidden="true" className="hidden h-5 border-border border-l wide:block" />
        <fieldset className={GROUP}>
          <legend className="sr-only">Card</legend>
          {CARD_CHOICES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === card}
              className={chip(c === card)}
              onClick={() => setCard(c)}
            >
              {c === EVERY_CARD ? "Every card" : CARD_TITLES[c]}
            </button>
          ))}
        </fieldset>
        <span className="ml-auto type-label-mono text-muted" aria-live="polite">
          {shown.length} shown
        </span>
      </div>
      <section
        aria-label="Trophy tiles"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling box is reachable by Tab, so a keyboard can scroll it.
        tabIndex={0}
        className="rounded-lg wide:max-h-trophy-grid wide:overflow-y-auto"
      >
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--container-trophy-tile)),1fr))] gap-x-5 gap-y-5">
          {shown.map((e) => (
            <li key={e.id} className="flex flex-col gap-2">
              <img
                src={published(trophyUrl(here(), e.id), generatedAt).href}
                alt={e.alt}
                loading="lazy"
                className={`block h-auto w-full max-w-card-narrow ${e.earned ? "" : "unearned"}`}
              />
              {/* The alt text says it too, so screen readers hear the level once. */}
              <span aria-hidden="true" className="self-end type-label-mono text-muted">
                {e.label}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
