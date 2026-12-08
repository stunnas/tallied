// How the Card studio picks a preset. On a roomy screen: a column with the count, the All presets button, and a list
// that goes round on an arc, with previous and next buttons. The chosen preset sits in the middle, largest, in its own
// accent and display face; the rest tilt away. The list is one listbox that keeps focus: the arrow keys move the choice
// itself (not just a highlight), Home and End go to the first and last, and a click picks a row; each row says its place
// in the presets' order, not on screen. The faded ends are only a look: every name is at full contrast once it's
// chosen, and in the All presets menu. On a smaller screen: one button with the chosen preset's swatch and name, which
// opens the menu.
import { type Mode, type Preset, STYLES } from "@tallied/render-cards";
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { LABEL } from "./classes.ts";
import { usePresetFace } from "./studio-preset-face.ts";
import { PresetMenu, Swatch } from "./studio-preset-menu.tsx";
import { PRESET_ORDER, presetRow, stepPreset } from "./studio-presets.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

const ROUND = "glass flex size-round shrink-0 cursor-pointer items-center justify-center rounded-full text-text";

const Chevron = ({ up }: { readonly up: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="size-5">
    <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The All presets button, and its menu in a popover. */
function MenuButton({
  preset,
  scheme,
  onChange,
  showChosen,
}: {
  readonly preset: Preset;
  readonly scheme: Mode;
  readonly onChange: (preset: Preset) => void;
  /** The smaller screen's button: the chosen preset's swatch and name across the column, rather than "All presets". */
  readonly showChosen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const row = presetRow(preset, scheme);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={showChosen ? `Preset: ${row.name}` : undefined}
        className={`glass flex h-touch shrink-0 cursor-pointer items-center gap-3 rounded-full px-5 type-label text-text ${
          showChosen ? "w-full" : "wide:h-tab"
        }`}
      >
        {showChosen ? (
          <>
            <Swatch row={row} />
            <span className="flex-1 text-left">{row.name}</span>
            <Chevron up={false} />
          </>
        ) : (
          <>
            <svg
              className="size-4"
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
      </PopoverTrigger>
      <PopoverContent label="All presets" align={showChosen ? "start" : "end"}>
        <PresetMenu
          preset={preset}
          scheme={scheme}
          onPick={(picked) => {
            onChange(picked);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The smaller screen's preset picker: a label and the one button that opens the menu. */
export function PresetPicker(props: {
  readonly preset: Preset;
  readonly scheme: Mode;
  readonly onChange: (preset: Preset) => void;
}) {
  return (
    <div className="flex flex-col gap-2 wide:max-w-preset-menu">
      <span className={LABEL} aria-hidden="true">
        Preset
      </span>
      <MenuButton {...props} showChosen />
    </div>
  );
}

/** How far a row sits from the chosen one, going round: the chosen one is 0, then 1, -1, 2, -2 and so on. */
function offsetOf(row: Preset, chosen: Preset): number {
  const n = PRESET_ORDER.length;
  const step = (((PRESET_ORDER.indexOf(row) - PRESET_ORDER.indexOf(chosen)) % n) + n) % n;
  return step > n / 2 ? step - n : step;
}

/** The rows shown on each side of the chosen one; the rest are hidden until the wheel turns them in. */
const SHOWN = 3;
/** Each row's size by its distance from the chosen one, as the type scale's heading, title, body and label sizes. */
const SCALES = (["heading", "title", "body", "label"] as const).map(
  (style) => STYLES[style].size / STYLES.heading.size,
);
/** The roomy screen's preset column: a wheel that goes round, turned by scrolling over it, by keys and by the arrows. */
export function PresetColumn({
  preset,
  scheme,
  onChange,
  settled,
}: {
  readonly preset: Preset;
  readonly scheme: Mode;
  readonly onChange: (preset: Preset) => void;
  /** Whether the stage has drawn the chosen look: the chosen name's face is fetched only then, as the card's are. */
  readonly settled: boolean;
}) {
  const id = useId();
  // The chosen name in its own preset's display face, once the choice has settled and the face is loaded.
  const face = usePresetFace(preset, settled);
  const n = PRESET_ORDER.length;
  const wheel = useRef<HTMLDivElement>(null);
  // Each row's offset at the last render, so a row going round from one end to the other moves at once.
  const lastOffsets = useRef(new Map<Preset, number>());
  const offsets = new Map(PRESET_ORDER.map((p) => [p, offsetOf(p, preset)]));
  useEffect(() => {
    lastOffsets.current = offsets;
  });
  // Scrolling over the wheel turns it a preset for each step's worth of scroll, either way, round and round. The
  // listener isn't passive, so the page doesn't scroll while the wheel turns.
  const turn = useRef({ preset, onChange, scrolled: 0 });
  turn.current.preset = preset;
  turn.current.onChange = onChange;
  useEffect(() => {
    const element = wheel.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      // Where the page scrolls (the studio doesn't fit the window), a scroll over the wheel scrolls the page.
      if (document.documentElement.scrollHeight > window.innerHeight) return;
      event.preventDefault();
      const state = turn.current;
      state.scrolled += event.deltaY;
      const steps = Math.trunc(state.scrolled / PRESET_WHEEL_STEP);
      if (steps === 0) return;
      state.scrolled -= steps * PRESET_WHEEL_STEP;
      state.preset = stepPreset(state.preset, steps);
      state.onChange(state.preset);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);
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
    <div className="flex flex-col gap-4 studio-fit:h-full">
      <div className="flex items-center justify-between gap-3">
        <span className={LABEL}>
          Preset · {PRESET_ORDER.indexOf(preset) + 1} / {n}
        </span>
        <MenuButton preset={preset} scheme={scheme} onChange={onChange} showChosen={false} />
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
        ref={wheel}
        role="listbox"
        tabIndex={0}
        aria-label="Presets"
        aria-activedescendant={`${id}-${preset}`}
        onKeyDown={onKey}
        // The focus ring is drawn on this box; the fade is on the rows inside, so it never hides the ring.
        className="rounded-md studio-fit:min-h-0 studio-fit:flex-1"
      >
        <div className="preset-drum fade-ends relative h-preset-list overflow-hidden studio-fit:h-full">
          {PRESET_ORDER.map((p) => {
            const row = presetRow(p, scheme);
            const offset = offsets.get(p) ?? 0;
            const distance = Math.abs(offset);
            const chosen = distance === 0;
            const last = lastOffsets.current.get(p);
            const jumps = last !== undefined && Math.abs(last - offset) > n / 2;
            return (
              // Picked by pointer here; by keyboard from the listbox, which keeps focus and points at the chosen row
              // (aria-activedescendant), so rows aren't focusable.
              // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox handles the keys for every row
              // biome-ignore lint/a11y/useFocusableInteractive: the listbox holds focus for every row
              <div
                key={p}
                id={`${id}-${p}`}
                role="option"
                aria-selected={chosen}
                aria-posinset={PRESET_ORDER.indexOf(p) + 1}
                aria-setsize={n}
                onClick={() => onChange(p)}
                className={`preset-row flex cursor-pointer items-center gap-3 whitespace-nowrap type-heading ${
                  jumps ? "preset-row-jump" : ""
                } ${chosen ? "preset-row-chosen" : "text-muted"} ${distance > SHOWN ? "pointer-events-none opacity-0" : ""}`}
                // Its place on the wheel, worked out here; and token colors, which no class can name: the chosen
                // preset's accent, and its dot.
                style={
                  {
                    "--offset": offset,
                    // How far right on the arc: the square of the distance, steepening toward the ends (by its cube), so
                    // the rows near the chosen one stay close and the far ones swing out. A hidden row waits where the
                    // last one shown is, so it comes in from there.
                    "--reach": Math.min(distance, SHOWN) ** 2 * (1 + Math.min(distance, SHOWN) / 2),
                    "--scale": SCALES[Math.min(distance, SCALES.length - 1)],
                    ...(chosen ? { color: row.accent } : {}),
                    ...(chosen && face !== undefined ? { fontFamily: `"${face}", var(--font-display)` } : {}),
                  } as CSSProperties
                }
              >
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 rounded-full"
                  // The gradient's stops are the dot's shape, as the glow's are in app.css; its colors are the preset's.
                  style={{ background: `radial-gradient(circle at 35% 30%, ${row.accent}, ${row.card} 80%)` }}
                />
                {row.name}
              </div>
            );
          })}
        </div>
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
