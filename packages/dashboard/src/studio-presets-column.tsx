// How the Card studio picks a preset. Beside a pointer on a roomy screen: a column with the count, the All presets
// button, and a list that goes round, the chosen preset in the middle in its own accent, its neighbors smaller toward
// the faded ends, with previous and next buttons. The list is one listbox: the arrow keys move the choice (it follows
// focus, as the arrows do), Home and End go to the first and last, and a click picks a row. Elsewhere: one button
// with the chosen preset's swatch and name, which opens the same menu.
import type { Preset } from "@tallied/render-cards";
import { type KeyboardEvent, useCallback, useId, useRef, useState } from "react";
import { LABEL } from "./classes.ts";
import { PresetMenu, Swatch } from "./studio-preset-menu.tsx";
import { PRESET_ORDER, presetRow, stepPreset } from "./studio-presets.ts";

const ROUND = "glass flex size-round shrink-0 cursor-pointer items-center justify-center rounded-full text-text";
/** How far from the chosen preset each row sits, and so its size: the chosen one largest. */
const SIZE = ["type-heading", "type-title font-display", "type-title font-display", "type-label font-display"];

const Chevron = ({ up }: { readonly up: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The All presets button, and the menu while it's open. */
function MenuButton({
  preset,
  scheme,
  onChange,
  wide,
}: {
  readonly preset: Preset;
  readonly scheme: "light" | "dark";
  readonly onChange: (preset: Preset) => void;
  /** The phone's button: the chosen preset's swatch and name across the column, rather than "All presets". */
  readonly wide: boolean;
}) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const row = presetRow(preset, scheme);
  return (
    <div className={wide ? "relative" : "relative shrink-0"}>
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={wide ? `Preset: ${row.name}` : undefined}
        onClick={() => setOpen((was) => !was)}
        className={`glass flex h-touch cursor-pointer items-center gap-3 rounded-full px-5 type-label text-text ${
          wide ? "w-full" : "wide:h-tab"
        }`}
      >
        {wide ? (
          <>
            <Swatch row={row} />
            <span className="flex-1 text-left">{row.name}</span>
            <Chevron up={false} />
          </>
        ) : (
          <>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
            </svg>
            All presets
          </>
        )}
      </button>
      {open ? <PresetMenu preset={preset} scheme={scheme} onPick={onChange} onClose={close} opener={opener} /> : null}
    </div>
  );
}

/** The phone's and tablet's preset picker: a label and the one button that opens the menu. */
export function PresetPicker(props: {
  readonly preset: Preset;
  readonly scheme: "light" | "dark";
  readonly onChange: (preset: Preset) => void;
}) {
  return (
    <div className="flex flex-col gap-2 wide:max-w-preset-menu">
      <span className={LABEL} aria-hidden="true">
        Preset
      </span>
      <MenuButton {...props} wide />
    </div>
  );
}

/** The roomy screen's preset column. */
export function PresetColumn({
  preset,
  scheme,
  onChange,
}: {
  readonly preset: Preset;
  readonly scheme: "light" | "dark";
  readonly onChange: (preset: Preset) => void;
}) {
  const id = useId();
  const n = PRESET_ORDER.length;
  // Every preset, turned round so the chosen one is in the middle.
  const middle = Math.floor((n - 1) / 2);
  const rows = Array.from({ length: n }, (_, i) => presetRow(stepPreset(preset, i - middle), scheme));
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const to =
      event.key === "ArrowDown"
        ? stepPreset(preset, 1)
        : event.key === "ArrowUp"
          ? stepPreset(preset, -1)
          : event.key === "Home"
            ? PRESET_ORDER[0]
            : event.key === "End"
              ? PRESET_ORDER[n - 1]
              : undefined;
    if (to === undefined) return;
    event.preventDefault();
    onChange(to);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className={LABEL}>
          Preset · {PRESET_ORDER.indexOf(preset) + 1} / {n}
        </span>
        <MenuButton preset={preset} scheme={scheme} onChange={onChange} wide={false} />
      </div>
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Previous preset"
          onClick={() => onChange(stepPreset(preset, -1))}
          className={ROUND}
        >
          <Chevron up />
        </button>
      </div>
      <div
        role="listbox"
        tabIndex={0}
        aria-label="Presets"
        aria-activedescendant={`${id}-${preset}`}
        onKeyDown={onKey}
        className="fade-ends flex h-preset-list flex-col justify-center gap-2 overflow-hidden rounded-md"
      >
        {rows.map((row, i) => {
          const distance = Math.abs(i - middle);
          const chosen = distance === 0;
          return (
            // Picked by pointer here; by keyboard from the listbox, which keeps focus.
            // The listbox keeps focus and points at the chosen row (aria-activedescendant), so rows aren't focusable.
            // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox handles the keys for every row
            // biome-ignore lint/a11y/useFocusableInteractive: the listbox holds focus for every row
            <div
              key={row.preset}
              id={`${id}-${row.preset}`}
              role="option"
              aria-selected={chosen}
              onClick={() => onChange(row.preset)}
              className={`flex min-h-touch cursor-pointer items-center gap-3 ${SIZE[Math.min(distance, SIZE.length - 1)]} ${
                chosen ? "" : "text-muted"
              }`}
              // Token colors, which no class can name: the chosen preset's accent, and its dot.
              style={chosen ? { color: row.accent } : undefined}
            >
              <span
                aria-hidden="true"
                className={`shrink-0 rounded-full ${chosen ? "size-4" : "size-3"}`}
                style={{ background: `radial-gradient(circle at 35% 30%, ${row.accent}, ${row.card} 80%)` }}
              />
              {row.name}
            </div>
          );
        })}
      </div>
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Next preset"
          onClick={() => onChange(stepPreset(preset, 1))}
          className={ROUND}
        >
          <Chevron up={false} />
        </button>
      </div>
    </div>
  );
}
