// The Card studio's stage controls: the layouts as large words, and the pill toggles for mode, width and language
// marks (the Copy button is studio-copy-buttons.tsx). The layouts are buttons with aria-pressed in a labelled group; each
// toggle row is a radio group (Radix's toggle group), whose arrow keys move between its choices.
import { CARD_LAYOUTS } from "@tallied/core";
import type { CardLook } from "@tallied/render-cards";
import { LABEL } from "./classes.ts";
import { nameOf } from "./studio-presets.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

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

/** A labelled row of pill toggles, one of which is chosen (ui/toggle-group.tsx). */
export function Toggles<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  labelOf = nameOf,
}: {
  /** What the label beside shows. */
  readonly label: string;
  /** The group's name for a screen reader, when it differs from the label. */
  readonly name?: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
  readonly labelOf?: (option: T) => string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={LABEL} aria-hidden="true">
        {label}
      </span>
      <ToggleGroup
        label={name ?? label}
        value={value}
        onChange={onChange}
        className="segment-track flex gap-1 rounded-full p-1"
      >
        {options.map((option) => (
          <TogglePill key={option} value={option}>
            {labelOf(option)}
          </TogglePill>
        ))}
      </ToggleGroup>
    </div>
  );
}
