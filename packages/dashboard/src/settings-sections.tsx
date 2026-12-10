// Settings' sections, each a list of rows: a setting's name, what it does, where it is in tallied.yml, and its control.
// On published settings a value the site publishes shows as text, and one it doesn't says "Not published"; the
// controls take `disabled` for read-only values to come, which keeps them announced. Every change is a ConfigEdit for
// the draft (settings-draft.ts), which keeps the rest of the file as written; the draft opens after signing in,
// planned next, so for now the controls show only on a draft.
import type { ConfigEdit } from "@tallied/core/edit-config";
import { Command } from "cmdk";
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import type { Shown } from "./settings-draft.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";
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

export function Schedule({ shown, onEdit }: { readonly shown: Shown; readonly onEdit: OnEdit }) {
  const [open, setOpen] = useState(false);
  // The search starts empty each time the list opens.
  const [query, setQuery] = useState("");
  // The list opens to its search, so typing and the arrow keys work at once: on each opening, even one while the last
  // closing still plays, when the list is still there and no autofocus would run again.
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => search.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const zone = shown.timezone;
  const list = useMemo(() => zones(zone), [zone]);
  const shownZone = zone ?? "UTC (not set)";
  const pick = (edit: ConfigEdit) => {
    setOpen(false);
    onEdit([edit]);
  };
  return (
    <>
      <Lead>The time zone your days count in. The daily run's time is set in your workflow file.</Lead>
      <Row
        name="Time zone"
        about="Days, hours, streaks and the Rhythm card follow it. Until you set one, everything counts in UTC."
        yaml="timezone"
      >
        {shown.editable ? (
          <Popover
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (next) setQuery("");
            }}
          >
            <PopoverTrigger
              aria-label={`Time zone: ${shownZone}`}
              className={`${TOUCH} glass cursor-pointer justify-between gap-3 justify-self-start rounded-md px-4 type-label wide:h-tab`}
            >
              {shownZone}
            </PopoverTrigger>
            <PopoverContent label="Time zones">
              <Command label="Search time zones" loop className="flex flex-col gap-3">
                <Command.Input
                  ref={search}
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Search time zones"
                  className="h-touch rounded-md border border-border bg-page px-4 type-label text-text placeholder:text-muted wide:h-tab"
                />
                <Command.List label="Time zones" className="max-h-preset-list overflow-y-auto p-1">
                  <Command.Empty className="p-3 type-caption text-muted">No time zone matches.</Command.Empty>
                  {zone === undefined ? null : (
                    <ZoneItem value="not set" label="Not set (UTC)" onPick={() => pick({ path: ["timezone"] })} />
                  )}
                  {list.map((name) => (
                    <ZoneItem
                      key={name}
                      value={name}
                      label={name}
                      chosen={name === zone}
                      onPick={() => pick({ path: ["timezone"], value: name })}
                    />
                  ))}
                </Command.List>
              </Command>
            </PopoverContent>
          </Popover>
        ) : (
          <span className="type-label">{shownZone}</span>
        )}
      </Row>
      <Row
        name="When it runs"
        about="Once a day, at the time in your workflow file's schedule. Settings can't change workflows, by design."
        yaml=".github/workflows · on.schedule"
      />
    </>
  );
}

function ZoneItem({
  value,
  label,
  chosen = false,
  onPick,
}: {
  readonly value: string;
  readonly label: string;
  readonly chosen?: boolean;
  readonly onPick: () => void;
}) {
  return (
    // The row the arrow keys are on is drawn as the Card studio's preset menu draws it: filled, with the accent's
    // outline, so it stands out on the popover's card.
    <Command.Item
      value={value}
      onSelect={onPick}
      className="flex min-h-touch cursor-pointer items-center justify-between gap-3 rounded-md px-3 type-label data-[selected=true]:bg-accent-soft data-[selected=true]:outline-2 data-[selected=true]:outline-accent data-[selected=true]:outline-offset-[calc(var(--spacing-1)*-1)] wide:min-h-tab"
    >
      {label}
      {chosen ? <span className="type-label-mono text-muted">Chosen</span> : null}
    </Command.Item>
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
