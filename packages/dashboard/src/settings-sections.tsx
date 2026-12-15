// Settings' sections, each a list of rows: a setting's name, what it does, where it is in tallied.yml, and its control.
// On published settings a value the site publishes shows as text, and one it doesn't says "Not published"; the
// controls take `disabled` for read-only values to come, which keeps them announced. Every change is a ConfigEdit for
// the draft (settings-draft.ts), which keeps the rest of the file as written; the draft opens once the owner signs
// in, and the controls show only on a draft.
import { DEFAULTS, hourLabel } from "@tallied/core";
import type { ConfigEdit } from "@tallied/core/edit-config";
import { type ReactNode, type RefObject, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import { ListItem, ListPicker } from "./list-picker.tsx";
import type { Shown } from "./settings-draft.ts";
import { Switch } from "./ui/switch.tsx";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

export type OnEdit = (edits: readonly ConfigEdit[]) => void;

export const NOT_PUBLISHED = "Not published";

/** A text field: on the card's fill with a border, the touch height on phones and the tab height beside a pointer. */
const FIELD =
  "h-touch min-w-0 flex-1 rounded-md border border-border bg-card px-4 type-label-mono text-text placeholder:text-muted wide:h-tab";

/** One setting: its name, what it does and where it is in tallied.yml, with its control at the end. */
function Row({
  name,
  about,
  yaml,
  children,
}: {
  readonly name: string;
  readonly about: ReactNode;
  readonly yaml: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-4 border-t border-border py-5 wide:grid-cols-[minmax(0,1fr)_auto] wide:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="type-label">{name}</span>
        <span className="type-caption text-muted">{about}</span>
        <code className="type-label-mono text-muted">{yaml}</code>
      </div>
      {children}
    </div>
  );
}

const Lead = ({ children }: { readonly children: ReactNode }) => (
  <p className="mb-4 type-body text-muted">{children}</p>
);

const Unknown = () => <span className="type-caption text-muted">{NOT_PUBLISHED}</span>;

export function Sources({ shown, onEdit }: { readonly shown: Shown; readonly onEdit: OnEdit }) {
  const coAuthored = shown.coAuthoredLines;
  const others = shown.countReposYouDontOwn;
  return (
    <>
      <Lead>Where your activity is read from. Each source names the secret its key arrives in, never a value.</Lead>
      <ul className="flex flex-col">
        {shown.sources.map((source) => (
          <li
            key={source.label}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-5 border-t border-border py-5"
          >
            <span className="type-label-mono text-muted">{source.label}</span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="type-label">GitHub</span>
              <code className="type-label-mono text-muted">secret: {source.secret}</code>
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-border py-5 type-caption text-muted">
        A new source also needs a step in your workflow, which Settings can't change. The setup guide shows it.
      </p>
      <Row
        name="Count repos you don't own"
        about="Your PRs, reviews and issues in repos no source owns, and your commits where you have a merged PR."
        yaml="countReposYouDontOwn"
      >
        {others === undefined ? (
          <Unknown />
        ) : (
          <Switch
            label="Count repos you don't own"
            checked={others}
            disabled={!shown.editable}
            onChange={(on) => onEdit([{ path: ["countReposYouDontOwn"], value: on }])}
          />
        )}
      </Row>
      <Row
        name="Lines in shared commits"
        about="Lines from a commit someone else is also on: none of them, split equally, or all. Such commits still count as commits."
        yaml="coAuthoredLines"
      >
        {coAuthored === undefined ? (
          <Unknown />
        ) : (
          <ToggleGroup
            label="Lines in shared commits"
            value={coAuthored}
            options={["none", "split", "full"] as const}
            disabled={!shown.editable}
            onChange={(value) => onEdit([{ path: ["coAuthoredLines"], value }])}
            className="segment-track inline-flex gap-1 justify-self-start rounded-full p-1"
          >
            <TogglePill value="none">None</TogglePill>
            <TogglePill value="split">Split</TogglePill>
            <TogglePill value="full">Full</TogglePill>
          </ToggleGroup>
        )}
      </Row>
    </>
  );
}

/**
 * Every time zone this browser knows, for the picker: UTC first, as it's the default. A browser that can't list them
 * offers UTC and the file's own zone, so Settings still opens there.
 */
function zones(current: string | undefined): readonly string[] {
  const known = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const rest = [...known, ...(current === undefined ? [] : [current])].filter((zone) => zone !== "UTC");
  return ["UTC", ...new Set(rest)];
}

/** The hour a run publishes from, as a time: 6 reads "06:00", and tallied.yml's default says so. */
export function hourText(hour: number | "default"): string {
  return hour === "default" ? `${hourLabel(DEFAULTS.scheduleHour)} (default)` : hourLabel(hour);
}

/** The hour list's first item, which unsets the hour. */
const UNSET_HOUR = `Not set (${hourLabel(DEFAULTS.scheduleHour)})`;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function Schedule({ shown, onEdit }: { readonly shown: Shown; readonly onEdit: OnEdit }) {
  const zone = shown.timezone;
  const list = useMemo(() => zones(zone), [zone]);
  const shownZone = zone ?? "UTC (not set)";
  const hour = shown.scheduleHour;
  return (
    <>
      <Lead>
        The time zone your days count in, and the hour your stats publish from each day.{" "}
        <a href="#help" className="underline underline-offset-(--spacing-2)">
          How the run time works
        </a>
      </Lead>
      <Row
        name="Time zone"
        about="Days, hours, streaks and the Rhythm card follow it. Until you set one, everything counts in UTC."
        yaml="timezone"
      >
        {shown.editable ? (
          <ListPicker
            name="Time zone"
            value={shownZone}
            list="time zones"
            one="time zone"
            chosen={zone ?? "not set"}
            onEdit={onEdit}
          >
            {(pick) => (
              <>
                <ListItem
                  value="not set"
                  label="Not set (UTC)"
                  chosen={zone === undefined}
                  onPick={() => pick([{ path: ["timezone"] }])}
                />
                {list.map((name) => (
                  <ListItem
                    key={name}
                    value={name}
                    label={name}
                    chosen={name === zone}
                    onPick={() => pick([{ path: ["timezone"], value: name }])}
                  />
                ))}
              </>
            )}
          </ListPicker>
        ) : (
          <span className="type-label">{shownZone}</span>
        )}
      </Row>
      <Row
        name="Publishes from"
        about="Each day's run publishes at the first hourly wake after this hour, in your time zone. That needs a workflow that wakes every hour, as the template's does from v0.9.0: one that runs once a day keeps its own time."
        yaml="schedule.hour"
      >
        {hour === undefined ? (
          <Unknown />
        ) : shown.editable ? (
          <ListPicker
            name="Publishes from"
            value={hourText(hour)}
            list="hours"
            one="hour"
            chosen={hour === "default" ? UNSET_HOUR : hourLabel(hour)}
            onEdit={onEdit}
          >
            {(pick) => (
              <>
                <ListItem
                  value={UNSET_HOUR}
                  label={UNSET_HOUR}
                  chosen={hour === "default"}
                  onPick={() => pick([{ path: ["schedule", "hour"] }])}
                />
                {HOURS.map((each) => (
                  <ListItem
                    key={each}
                    value={hourLabel(each)}
                    label={hourLabel(each)}
                    chosen={each === hour}
                    onPick={() => pick([{ path: ["schedule", "hour"], value: each }])}
                  />
                ))}
              </>
            )}
          </ListPicker>
        ) : (
          <span className="type-label">{hourText(hour)}</span>
        )}
      </Row>
    </>
  );
}

export function Advanced({ shown, onEdit }: { readonly shown: Shown; readonly onEdit: OnEdit }) {
  const exclude = shown.exclude;
  const adder = useRef<HTMLInputElement>(null);
  return (
    <>
      <Lead>Paths whose lines don't count, in any repo.</Lead>
      <Row
        name="Excluded paths"
        about="With a slash, a path matches from the repo's root (docs/**); without one, a file name anywhere (*.snap)."
        yaml="exclude"
      >
        {exclude === undefined ? <Unknown /> : exclude.length === 0 ? <span className="type-label">None</span> : null}
      </Row>
      {exclude === undefined ? null : (
        <ul className="flex flex-col gap-3 pb-5">
          {exclude.map((glob, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a path is edited by its place in the list, which is its key
            <li key={i} className="flex items-center gap-3">
              <PathInput
                label={`Excluded path ${i + 1}`}
                value={glob}
                editable={shown.editable}
                onChange={(value) => onEdit([{ path: ["exclude", i], value }])}
              />
              {shown.editable ? (
                <button
                  type="button"
                  aria-label={`Remove excluded path ${i + 1}`}
                  onClick={() => {
                    // The last row's button goes with its row, so focus moves on to the field for a new path.
                    if (i === exclude.length - 1) adder.current?.focus();
                    onEdit([{ path: ["exclude", i] }]);
                  }}
                  className={`${TOUCH} cursor-pointer px-3 type-label text-muted underline underline-offset-(--spacing-2)`}
                >
                  Remove
                </button>
              ) : null}
            </li>
          ))}
          {shown.editable ? (
            <AddPath field={adder} onAdd={(glob) => onEdit([{ path: ["exclude", exclude.length], value: glob }])} />
          ) : null}
        </ul>
      )}
    </>
  );
}

/**
 * A path as typed. It keeps what the reader types even while the draft refuses it (an empty path, say, which the
 * banner then names), and takes the draft's value again when that changes, such as on a removal above it.
 */
function PathInput({
  label,
  value,
  editable,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly editable: boolean;
  readonly onChange: (value: string) => void;
}) {
  const [typed, setTyped] = useState(value);
  const [from, setFrom] = useState(value);
  if (value !== from) {
    setFrom(value);
    setTyped(value);
  }
  return (
    <input
      aria-label={label}
      value={typed}
      readOnly={!editable}
      spellCheck={false}
      onChange={(event) => {
        setTyped(event.currentTarget.value);
        onChange(event.currentTarget.value);
      }}
      className={FIELD}
    />
  );
}

/** A new path, added to the list when it isn't blank. */
function AddPath({
  field,
  onAdd,
}: {
  readonly field: RefObject<HTMLInputElement | null>;
  readonly onAdd: (glob: string) => void;
}) {
  const [glob, setGlob] = useState("");
  return (
    <li>
      <form
        className="flex items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (glob.trim() === "") return;
          onAdd(glob);
          setGlob("");
        }}
      >
        <input
          ref={field}
          aria-label="A path to exclude"
          placeholder="docs/**"
          value={glob}
          spellCheck={false}
          onChange={(event) => setGlob(event.currentTarget.value)}
          className={FIELD}
        />
        <button type="submit" className={`${TOUCH} glass cursor-pointer rounded-full px-5 type-label wide:h-tab`}>
          Add
        </button>
      </form>
    </li>
  );
}
