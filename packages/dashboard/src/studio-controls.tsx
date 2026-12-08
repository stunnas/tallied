// The Card studio's stage controls: the layouts as large words, the pill toggles for mode, width and language marks,
// and the two Copy buttons. Each choice is a button with aria-pressed in a labelled group, so a screen reader hears
// which is chosen; the toggles are at least the touch height on phones and the tab height beside a pointer.
import { CARD_LAYOUTS } from "@tallied/core";
import type { CardLook } from "@tallied/render-cards";
import { useState } from "react";
import { LABEL } from "./classes.ts";
import { nameOf } from "./studio-presets.ts";

/** The layouts as large words: the chosen one in the text color, the others dimmed. */
export function LayoutWords({
  value,
  onChange,
}: {
  readonly value: CardLook["layout"];
  readonly onChange: (layout: CardLook["layout"]) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap items-baseline gap-x-6 gap-y-2">
      <legend className="sr-only">Layout</legend>
      {CARD_LAYOUTS.map((layout) => (
        <button
          key={layout}
          type="button"
          aria-pressed={layout === value}
          onClick={() => onChange(layout)}
          className={`cursor-pointer type-layout-word wide:type-hero-figure ${layout === value ? "text-text" : "dimmed"}`}
        >
          {nameOf(layout)}
        </button>
      ))}
    </fieldset>
  );
}

/** A labelled row of pill toggles, one of which is chosen. */
export function Toggles<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  labelOf = nameOf,
}: {
  /** What the label above shows. */
  readonly label: string;
  /** The group's name for a screen reader, when it differs from the label. */
  readonly name?: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
  readonly labelOf?: (option: T) => string;
}) {
  return (
    <fieldset className="flex min-w-0 items-center gap-3">
      <legend className="sr-only">{name ?? label}</legend>
      <span className={LABEL} aria-hidden="true">
        {label}
      </span>
      <div className="segment-track flex gap-1 rounded-full p-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`h-touch cursor-pointer whitespace-nowrap rounded-full px-4 type-label wide:h-tab ${
              option === value ? "bg-text text-page" : "text-text"
            }`}
          >
            {labelOf(option)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

type Copied = { readonly what: "snippet" | "settings" | "failed"; readonly count: number } | undefined;

/**
 * Copy snippet, and Copy settings when the chosen look isn't the published one, with a line saying what each gives.
 * What was copied, or that the browser didn't allow it, is announced. The studio gives it a key of what it copies, so
 * a new card or look starts it afresh, without the last "Copied".
 */
export function CopyButtons({
  ready,
  snippet,
  settings,
}: {
  /** Whether the card shown is the one chosen; until then the buttons are there but disabled. */
  readonly ready: boolean;
  readonly snippet: string;
  readonly settings?: string;
}) {
  const [copied, setCopied] = useState<Copied>(undefined);
  // Each copy counts, so copying the same thing again is announced again.
  const done = (what: "snippet" | "settings" | "failed") =>
    setCopied((was) => ({ what, count: (was?.count ?? 0) + 1 }));
  const copy = (what: "snippet" | "settings", text: string) =>
    // Where the browser has no clipboard here (an insecure page, some embedded views), the call itself throws.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => done(what),
        () => done("failed"),
      );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={() => void copy("snippet", snippet)}
          className="h-touch w-full cursor-pointer rounded-full bg-action-fill px-6 type-label text-action-text disabled:cursor-wait wide:w-auto"
        >
          Copy snippet
        </button>
        {settings === undefined ? null : (
          <button
            type="button"
            disabled={!ready}
            onClick={() => void copy("settings", settings)}
            className="glass h-touch cursor-pointer rounded-full px-6 type-label text-text disabled:cursor-wait"
          >
            Copy settings
          </button>
        )}
      </div>
      <p className="type-caption text-muted">
        {settings === undefined
          ? "The snippet shows this card from your site, drawn in this look."
          : "The snippet shows this card from your site, in tallied.yml's look. Paste the settings into tallied.yml, " +
            "under cards, and the next run publishes this look."}
      </p>
      <p aria-live="polite" className="type-caption text-text">
        {copied === undefined ? null : (
          <span key={copied.count}>
            {copied.what === "snippet"
              ? "Copied the snippet."
              : copied.what === "settings"
                ? "Copied the settings."
                : "Your browser didn't allow copying."}
          </span>
        )}
      </p>
    </div>
  );
}
