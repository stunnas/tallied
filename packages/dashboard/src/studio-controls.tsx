// The Card studio's stage controls: the layouts as large words, and the pill toggles for mode, width and language
// marks (the Copy button is studio-copy-buttons.tsx). The layouts are buttons with aria-pressed in a labelled group; each
// toggle row is a radio group (Radix's toggle group), whose arrow keys move between its choices.
import { CARD_LAYOUTS } from "@tallied/core";
import type { CardLook } from "@tallied/render-cards";
import { LABEL } from "./classes.ts";
import { nameOf } from "./studio-presets.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

/**
 * The layouts as large words, on one line: the chosen one in the text color, the others dimmed. Where they don't fit (a
 * phone), the line scrolls sideways on its own, and the chosen one is brought into view.
 */
export function LayoutWords({
  value,
  onChange,
}: {
  readonly value: CardLook["layout"];
  readonly onChange: (layout: CardLook["layout"]) => void;
}) {
  return (
    <fieldset
      data-scrolls-sideways
      // Only ever sideways: the large words' descenders reach below their line, which would otherwise make it scroll
      // up and down too, so they get room below and the other way is clipped. Where the screen is wide they fit, so it
      // doesn't scroll at all.
      className="-mx-5 flex min-w-0 items-baseline gap-6 overflow-x-auto overflow-y-hidden whitespace-nowrap px-5 pb-2 wide:mx-0 wide:overflow-visible wide:px-0"
    >
      <legend className="sr-only">Layout</legend>
      {CARD_LAYOUTS.map((layout) => (
        <button
          key={layout}
          type="button"
          aria-pressed={layout === value}
          onClick={(event) => {
            onChange(layout);
            event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}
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
        options={options}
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
