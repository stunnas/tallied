// Settings' trophy shelf, in the Cards section: the profile card's places above every trophy, drawn as the cards draw
// its badge and level tally (render-cards' TROPHY_ICONS and TALLY), earned ones in the play color with their level in
// words as well, by the card each belongs to. Choosing a trophy puts it in the next empty place or takes it off;
// choosing a place and then another swaps them. A control that goes away with its choice hands focus to one that
// stays, as Settings' other sections do.

import { type DataFile, SHOWN_TROPHIES, TROPHY_CARDS, trophies } from "@tallied/core";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { ICON_GRID, type IconShape, TALLY, TROPHY_ICONS } from "@tallied/render-cards/trophy-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { TEXT_LINK } from "./classes.ts";
import { pill } from "./pill.ts";
import { PLACES, pickTrophy, type ShelfTrophy, shelf, swapTrophies } from "./settings-cards.ts";

/** A trophy's badge, as the cards draw it: its icon in a rounded square, in the play color once earned. */
function Badge({
  id,
  earned,
  small = false,
}: {
  readonly id: string;
  readonly earned: boolean;
  readonly small?: boolean;
}) {
  const shapes: readonly IconShape[] = TROPHY_ICONS[id] ?? [];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center border ${small ? "size-7 rounded-sm" : "size-8 rounded-md"} ${earned ? "border-play text-play" : "border-muted text-muted"}`}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${ICON_GRID} ${ICON_GRID}`}
        className={small ? "size-5" : "size-6"}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {shapes.map((shape, i) =>
          "path" in shape ? (
            <path key={String(i)} d={shape.path} />
          ) : "circle" in shape ? (
            <circle key={String(i)} cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
          ) : (
            <rect
              key={String(i)}
              x={shape.rect[0]}
              y={shape.rect[1]}
              width={shape.rect[2]}
              height={shape.rect[3]}
              rx={shape.rect[4]}
            />
          ),
        )}
      </svg>
    </span>
  );
}

/**
 * A trophy's level as its tile's tally: an upright a level, the gate across the four at the fifth, lit in the play
 * color up to its level and the muted text color past it, which stands 3:1 on the card. The words say it too.
 */
function Tally({ level, max }: { readonly level: number; readonly max: number }) {
  if (max <= 1) return null;
  const lit = (on: boolean) => (on ? "stroke-play" : "stroke-muted");
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${TALLY.width} ${TALLY.height}`}
      className="h-4"
      style={{ aspectRatio: `${TALLY.width} / ${TALLY.height}` }}
    >
      {TALLY.uprights.slice(0, Math.min(max, TALLY.uprights.length)).map((x, i) => (
        <line
          key={x}
          x1={x}
          y1={TALLY.top}
          x2={x}
          y2={TALLY.bottom}
          strokeWidth={TALLY.stroke}
          strokeLinecap="round"
          className={lit(i < level)}
        />
      ))}
      {max >= 5 ? (
        <line {...TALLY.gate} strokeWidth={TALLY.stroke} strokeLinecap="round" className={lit(level >= 5)} />
      ) : null}
    </svg>
  );
}

export function TrophyShelf({
  file,
  picked,
  onPick,
}: {
  readonly file: DataFile;
  readonly picked: readonly string[];
  readonly onPick: (picked: readonly string[]) => void;
}) {
  const [earnedOnly, setEarnedOnly] = useState(false);
  const [moving, setMoving] = useState<number | undefined>(undefined);
  const [said, setSaid] = useState("");
  // Core's reading of every trophy depends on the file alone; the places depend on what's picked.
  const all = useMemo(() => trophies(file), [file]);
  const entries = useMemo(() => shelf(all, picked), [all, picked]);
  const byId = new Map(entries.map((entry) => [entry.trophy.id, entry]));
  const earned = entries.filter((entry) => entry.earned).length;
  const full = picked.length >= SHOWN_TROPHIES;
  // Where focus goes when the control that had it goes away: the card's places, which always stay.
  const places = useRef<HTMLOListElement>(null);
  // A message said again is cleared first, so a screen reader reads it again: the newest one only, and none once the
  // shelf has gone.
  const frame = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    },
    [],
  );
  const say = (text: string) => {
    setSaid("");
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      setSaid(text);
    });
  };
  const nameOf = (id: string | undefined) => (id === undefined ? "" : (byId.get(id)?.trophy.name ?? id));
  const choose = (entry: ShelfTrophy, fromPlace = false) => {
    const next = pickTrophy(picked, entry.trophy.id);
    if (next === undefined) {
      say(`${SHOWN_TROPHIES} are picked. Take one off to add ${entry.trophy.name}.`);
      return;
    }
    setMoving(undefined);
    say(
      entry.place === undefined
        ? `${entry.trophy.name} is ${PLACES[next.length - 1]} on the card.`
        : `${entry.trophy.name} is off the card.`,
    );
    // Remove takes its own place's buttons away.
    if (fromPlace) places.current?.focus();
    onPick(next);
  };
  const place = (i: number) => {
    if (moving === undefined) {
      setMoving(i);
      say(`Choose another place to swap ${nameOf(picked[i])} with.`);
      return;
    }
    setMoving(undefined);
    if (moving === i) {
      say("Nothing swapped.");
      return;
    }
    const next = swapTrophies(picked, moving, i);
    say(`Swapped: ${next.map(nameOf).join(", ")}.`);
    onPick(next);
  };
  return (
    <div className="flex flex-col gap-4 pb-5">
      <p className="type-caption text-muted">
        Pick up to {SHOWN_TROPHIES}, in order. The card shows the ones you pick once they're earned; with none picked,
        it shows your {SHOWN_TROPHIES} highest.
      </p>
      <code className="type-label-mono text-muted">cards.trophies</code>
      <ol ref={places} tabIndex={-1} aria-label="On your profile card" className="flex flex-wrap gap-3">
        {PLACES.map((word, i) => {
          const entry = byId.get(picked[i] ?? "");
          if (entry === undefined)
            return (
              <li
                key={word}
                className="flex h-touch items-center rounded-full border border-muted border-dashed px-5 type-caption text-muted"
              >
                {i + 1}. Empty
              </li>
            );
          return (
            <li key={entry.trophy.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={moving === i}
                aria-label={`${i + 1}. ${entry.trophy.name}, ${word} on the card: choose it, then another place, to swap them`}
                onClick={() => place(i)}
                className="flex h-touch cursor-pointer items-center gap-3 rounded-full border border-border bg-card py-1 pr-5 pl-1 type-label aria-pressed:border-text"
              >
                <Badge id={entry.trophy.id} earned={entry.earned} small />
                {i + 1}. {entry.trophy.name}
              </button>
              <button
                type="button"
                className={TEXT_LINK}
                aria-label={`Remove ${entry.trophy.name} from the card`}
                onClick={() => choose(entry, true)}
              >
                Remove
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Trophies shown</legend>
          <button
            type="button"
            aria-pressed={!earnedOnly}
            className={pill(!earnedOnly, "px-4")}
            onClick={() => setEarnedOnly(false)}
          >
            All {entries.length}
          </button>
          <button
            type="button"
            aria-pressed={earnedOnly}
            className={pill(earnedOnly, "px-4")}
            onClick={() => setEarnedOnly(true)}
          >
            Earned {earned}
          </button>
        </fieldset>
        {picked.length === 0 ? null : (
          <button
            type="button"
            className={TEXT_LINK}
            onClick={() => {
              setMoving(undefined);
              say(`None picked: the card shows your ${SHOWN_TROPHIES} highest.`);
              // Clear goes with the picks, so focus moves to the places first.
              places.current?.focus();
              onPick([]);
            }}
          >
            Clear: show my highest
          </button>
        )}
      </div>
      {/* Beside the shelf, where a tap on it is seen, and the places' messages too. */}
      <p role="status" className="type-caption text-muted empty:hidden">
        {said}
      </p>
      {full ? (
        <p className="type-caption text-muted">{SHOWN_TROPHIES} are picked: take one off to add another.</p>
      ) : null}
      {TROPHY_CARDS.map((card) => {
        const shown = entries.filter((entry) => entry.trophy.card === card && (!earnedOnly || entry.earned));
        if (shown.length === 0) return null;
        return (
          <section key={card} aria-label={`${CARD_TITLES[card]} trophies`} className="flex flex-col gap-2">
            <h4 className="type-label-mono text-muted uppercase">{CARD_TITLES[card]}</h4>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-10),1fr))] gap-2">
              {shown.map((entry) => (
                <li key={entry.trophy.id} className="flex">
                  <button
                    type="button"
                    aria-pressed={entry.place !== undefined}
                    aria-disabled={full && entry.place === undefined}
                    onClick={() => choose(entry)}
                    className="relative flex w-full cursor-pointer flex-col items-center gap-2 rounded-md border border-border bg-card px-2 py-3 text-center aria-pressed:border-text aria-disabled:cursor-not-allowed aria-disabled:border-dashed"
                  >
                    {entry.place === undefined ? null : (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-text type-label-mono text-page"
                      >
                        {entry.place}
                      </span>
                    )}
                    <Badge id={entry.trophy.id} earned={entry.earned} />
                    {/* The name first, so a screen reader hears it first; the level shows above it. */}
                    <span className={`order-last type-caption ${entry.earned ? "text-text" : "text-muted"}`}>
                      {entry.trophy.name}
                    </span>
                    <Tally level={entry.trophy.level} max={entry.trophy.maxLevel} />
                    <span className="type-caption text-muted">
                      <span className="sr-only">, </span>
                      {entry.level}
                    </span>
                    {entry.place === undefined ? null : (
                      <span className="sr-only">, {PLACES[entry.place - 1]} on the card</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
