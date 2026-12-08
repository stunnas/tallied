// The Card studio's stage controls: the layouts as large words, and the pill toggles for mode, width and language
// marks (the Copy buttons are studio-copy-buttons.tsx). Each choice is a button with aria-pressed in a labelled group,
// so a screen reader hears which is chosen; the toggles are at least the touch height on phones and the tab height
// beside a pointer.
import { CARD_LAYOUTS } from "@tallied/core";
import type { CardLook } from "@tallied/render-cards";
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
