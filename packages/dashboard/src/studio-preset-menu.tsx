// The Card studio's All presets menu: a search field over every preset, each row with its swatch, its name (and
// "default" for the default) and its two faces, and a status line saying how many match. The field keeps focus while
// the arrow keys move through the rows (aria-activedescendant), and Enter or a click picks a row. Escape, or picking a
// row, closes the menu and gives focus back to the button that opened it; a click outside closes it, and so does focus
// leaving it (by Tab), so focus never sits behind it.
import type { Mode, Preset } from "@tallied/render-cards";
import { type FocusEvent, type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from "react";
import { matchingPresets, PRESET_ORDER, type PresetRow } from "./studio-presets.ts";

/** What each of a swatch's colors is (studio-presets.ts' PresetRow.swatch). */
const SWATCH_PARTS = ["card", "accent", "play", "chart-3"] as const;

/** A preset's four colors side by side, from the token file. */
export function Swatch({ row, tall = false }: { readonly row: PresetRow; readonly tall?: boolean }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 overflow-hidden rounded-sm border border-border">
      {SWATCH_PARTS.map((part, i) => (
        // Token colors, which no class can name: each preset's own.
        <span key={part} className={tall ? "h-6 w-3" : "h-4 w-3"} style={{ backgroundColor: row.swatch[i] }} />
      ))}
    </span>
  );
}

export function PresetMenu({
  preset,
  scheme,
  onPick,
  onClose,
  opener,
}: {
  readonly preset: Preset;
  readonly scheme: Mode;
  readonly onPick: (preset: Preset) => void;
  readonly onClose: () => void;
  /** The button that opened the menu, which takes focus back when it closes by key or pick. */
  readonly opener: RefObject<HTMLButtonElement | null>;
}) {
  const [query, setQuery] = useState("");
  const rows = matchingPresets(query, scheme);
  const [active, setActive] = useState<Preset | undefined>(preset);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const activeRow = rows.find((row) => row.preset === active) ?? rows[0];
  const activePreset = activeRow?.preset;

  const close = () => {
    onClose();
    opener.current?.focus();
  };
  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !opener.current?.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose, opener]);
  useEffect(() => {
    if (activePreset !== undefined)
      document.getElementById(`${id}-${activePreset}`)?.scrollIntoView({ block: "nearest" });
  }, [activePreset, id]);

  // Focus leaving the menu for anything but its opener closes it.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next !== null && !panel.current?.contains(next) && !opener.current?.contains(next)) onClose();
  };
  const onPanelKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
  };
  const onFieldKey = (event: KeyboardEvent<HTMLInputElement>) => {
    const at = activeRow === undefined ? -1 : rows.indexOf(activeRow);
    const go = (i: number) => setActive(rows[(i + rows.length) % rows.length]?.preset);
    if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(rows.length - 1);
    else if (event.key === "Enter" && activeRow !== undefined) {
      onPick(activeRow.preset);
      close();
    } else return;
    event.preventDefault();
  };

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label="All presets"
      onBlur={onBlur}
      onKeyDown={onPanelKey}
      className="absolute top-full right-0 left-0 z-10 mt-3 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-2 roomy:left-auto roomy:w-screen roomy:max-w-preset-menu"
    >
      <label className="flex h-touch items-center gap-3 rounded-md border border-border bg-page px-4 focus-within:outline-2 focus-within:outline-accent focus-within:outline-offset-(--spacing-1)">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <span className="sr-only">Search presets</span>
        <input
          ref={field}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={activePreset === undefined ? undefined : `${id}-${activePreset}`}
          aria-autocomplete="list"
          placeholder={`Search ${PRESET_ORDER.length} presets`}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(undefined);
          }}
          onKeyDown={onFieldKey}
          // The ring is the label's, around the whole field.
          className="min-w-0 flex-1 bg-transparent type-body text-text outline-none placeholder:text-muted"
        />
      </label>
      <p role="status" className={rows.length === 0 ? "px-4 py-3 type-body text-muted" : "sr-only"}>
        {rows.length === 0 ? "No preset matches." : `${rows.length} ${rows.length === 1 ? "preset" : "presets"}`}
      </p>
      <div
        id={`${id}-list`}
        role="listbox"
        aria-label="Presets"
        // Not a Tab stop of its own, though it scrolls: the search field drives it.
        tabIndex={-1}
        className="flex max-h-preset-list flex-col gap-1 overflow-y-auto"
      >
        {rows.map((row) => (
          // Picked by pointer here; by keyboard from the search field, which keeps focus and points at the active row
          // (aria-activedescendant), so rows aren't focusable.
          // biome-ignore lint/a11y/useKeyWithClickEvents: the field above handles the keys for every row
          // biome-ignore lint/a11y/useFocusableInteractive: the field above holds focus for every row
          <div
            key={row.preset}
            id={`${id}-${row.preset}`}
            role="option"
            aria-selected={row.preset === preset}
            onClick={() => {
              onPick(row.preset);
              close();
            }}
            className={`grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-md px-4 py-3 ${
              row.preset === activePreset ? "bg-accent-soft" : ""
            }`}
          >
            <Swatch row={row} tall />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="type-body text-text">
                {row.name}
                {row.isDefault ? <span className="text-muted"> · default</span> : null}
              </span>
              <span className="type-label-mono text-muted">{row.faces}</span>
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
              className={`size-5 ${row.preset === preset ? "text-accent" : "invisible"}`}
            >
              <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
