// The Card studio's All presets menu, in a popover (ui/popover.tsx): a search field over every preset, each row with its
// swatch, its name (and "default" for the default) and its display and text faces (one name where they're the same), a check on the chosen one, and a status line
// saying how many match. It's cmdk's command menu: the field keeps focus while the arrow keys move through the rows,
// and Enter or a click picks one. Escape, a pick, a click outside or focus leaving it closes it (Radix's popover), and
// focus goes back to the button that opened it.
import type { Mode, Preset } from "@tallied/render-cards";
import { Command } from "cmdk";
import { useState } from "react";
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
}: {
  readonly preset: Preset;
  readonly scheme: Mode;
  readonly onPick: (preset: Preset) => void;
}) {
  const [query, setQuery] = useState("");
  // The row the arrow keys are on: the chosen preset at first.
  const [active, setActive] = useState<string>(preset);
  const rows = matchingPresets(query, scheme);
  return (
    // The search is the studio's own (by name or face, studio-presets.ts), so cmdk's own filter is off.
    <Command
      label="Search presets"
      shouldFilter={false}
      loop
      value={active}
      onValueChange={setActive}
      className="flex flex-col gap-3"
    >
      <div className="flex h-touch items-center gap-3 rounded-md border border-border bg-page px-4 focus-within:outline-2 focus-within:outline-accent focus-within:outline-offset-(--spacing-1)">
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
        <Command.Input
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            setActive(matchingPresets(next, scheme)[0]?.preset ?? "");
          }}
          placeholder={`Search ${PRESET_ORDER.length} presets`}
          // The ring is the box's, around the whole field.
          className="min-w-0 flex-1 bg-transparent type-body text-text outline-none placeholder:text-muted"
        />
      </div>
      <p role="status" className={rows.length === 0 ? "px-4 py-3 type-body text-muted" : "sr-only"}>
        {rows.length === 0 ? "No preset matches." : `${rows.length} ${rows.length === 1 ? "preset" : "presets"}`}
      </p>
      <Command.List label="Matching presets" className="max-h-preset-list overflow-y-auto">
        <div className="flex flex-col gap-1">
          {rows.map((row) => (
            <Command.Item
              key={row.preset}
              value={row.preset}
              onSelect={() => onPick(row.preset)}
              className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-md px-4 py-3 data-[selected=true]:bg-accent-soft data-[selected=true]:outline-2 data-[selected=true]:outline-accent data-[selected=true]:outline-offset-[calc(var(--spacing-1)*-1)]"
            >
              <Swatch row={row} tall />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="type-body text-text">
                  {row.name}
                  {row.isDefault ? <span className="text-muted"> · default</span> : null}
                  {row.preset === preset ? <span className="sr-only"> · chosen</span> : null}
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
            </Command.Item>
          ))}
        </div>
      </Command.List>
    </Command>
  );
}
