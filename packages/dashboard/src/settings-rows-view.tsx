// Privacy's anonymous rows (settings-rows.ts works them out): each "Private project N" row with what the site last
// published for it and what it shows, and, on a draft, its node ID, its own level and Remove; a removed row stays,
// struck through, with Restore, until Save. Then a field to add a private repo by its ID, and the GitHub CLI command
// that lists the owner's private repos with their IDs, which Settings never runs or sees the output of. Signed out,
// only what tallied.json publishes: each row by its number and what it shows, never its ID.

import { anonymousLabel } from "@tallied/core";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { BUTTON, FIELD, TOUCH } from "./classes.ts";
import { useMedia } from "./media.ts";
import { NAMES, numbersText, SHOW_LEVELS } from "./settings-labels.ts";
import { Marks } from "./settings-mark.tsx";
import { kindsFor, type Mark } from "./settings-marks.ts";
import { levelEdits, NOTHING_YET, ROW_LEVELS, type Rows, type RowView } from "./settings-rows.ts";
import type { Marking, OnEdit } from "./settings-sections.tsx";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

/** What the rows' controls do to the draft; undefined signed out, where nothing changes. */
export interface RowsEditing {
  readonly onEdit: OnEdit;
  /** Adds the repo by the ID typed, or says why it can't. */
  readonly onAdd: (typed: string) => string | undefined;
  readonly onRemove: (row: RowView) => void;
  readonly onRestore: (row: RowView) => void;
  /** The owner's login, from the site's address, for the command that lists their private repos. */
  readonly login: string | undefined;
}

const LEVEL_NAMES = { default: "Default", ...SHOW_LEVELS } as const;

const LINK = `${TOUCH} cursor-pointer px-3 type-label text-muted underline underline-offset-(--spacing-2)`;

const name = (row: RowView) => anonymousLabel(row.number);

/** A row's marks: those on its number, from a new row, a raised or lowered level, or its removal. */
const marksOn = (marks: readonly Mark[], row: RowView) => marks.filter((mark) => mark.number === row.number);

export function AnonymousRows({
  rows,
  marking,
  editing,
}: {
  readonly rows: Rows;
  readonly marking: Marking;
  readonly editing: RowsEditing | undefined;
}) {
  const field = useRef<HTMLInputElement>(null);
  // Where focus goes once an edit has drawn: Remove's row turns into its Restore, or goes and leaves the field.
  const [focusTo, setFocusTo] = useState<string | undefined>(undefined);
  const ids = useId();
  useEffect(() => {
    if (focusTo === undefined) return;
    setFocusTo(undefined);
    document.getElementById(focusTo)?.focus();
  }, [focusTo]);
  const shown = rows.rows.filter((row) => row.state !== "removed").length;
  const retired = rows.retired.length === 0 ? "" : ` · ${retiredWords(rows.retired)} retired`;
  return (
    <div className="flex flex-col border-t border-border">
      <div className="grid grid-cols-1 items-center gap-4 py-5 wide:grid-cols-[minmax(0,1fr)_auto] wide:gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="type-label">{NAMES.anonymousRows}</h3>
          <span className="type-caption text-muted">
            A private repo as its own row, named only Private project N.
            {editing === undefined ? "" : " A new row waits for a run you approve."}
          </span>
          <code className="type-label-mono text-muted">private.anonymousRows · private.retiredNumbers</code>
        </div>
        <span className="type-label">
          {shown === 1 ? "1 row" : `${shown} rows`}
          {retired}
        </span>
      </div>
      {rows.rows.length === 0 ? null : (
        <ul className="flex flex-col" aria-label={NAMES.anonymousRows}>
          {rows.rows.map((row) => (
            <RowItem
              key={`${row.state === "removed" ? "removed" : "row"} ${row.number}`}
              row={row}
              rows={rows}
              marking={marking}
              editing={editing}
              ids={ids}
              onFocusTo={setFocusTo}
              field={field}
            />
          ))}
        </ul>
      )}
      {editing === undefined ? (
        <div className="mb-5 flex flex-col gap-2 rounded-lg border border-border p-5">
          <span className="type-label">Sign in to add or remove rows</span>
          <span className="type-caption text-muted">
            Signed out, Settings shows only what tallied.json publishes: each row by its number and what it shows, never
            the repo it is.
          </span>
        </div>
      ) : (
        <>
          <AddRow rows={rows} editing={editing} field={field} />
          <FindId login={editing.login} />
        </>
      )}
    </div>
  );
}

/** "number 2", or "numbers 2 and 3". */
const retiredWords = (numbers: readonly number[]) =>
  numbers.length === 1 ? `number ${numbers[0]}` : `numbers ${numbersText(numbers)}`;

function RowItem({
  row,
  rows,
  marking,
  editing,
  ids,
  onFocusTo,
  field,
}: {
  readonly row: RowView;
  readonly rows: Rows;
  readonly marking: Marking;
  readonly editing: RowsEditing | undefined;
  readonly ids: string;
  readonly onFocusTo: (id: string) => void;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  const removed = row.state === "removed";
  const marks = marksOn(marking.marks, row);
  const kinds = kindsFor(marks, ["anonymous-row", "anonymous-show"]);
  const marksId = `${ids}-marks-${row.number}`;
  const control = (what: string) => `${ids}-${what}-${row.number}`;
  // What it published, then what it shows: "Published: 412 commits · 18,204 lines changed · shows Lines".
  const shows = `shows ${SHOW_LEVELS[row.show]}${editing !== undefined && row.level === "default" ? ", the rows' default" : ""}`;
  const published =
    row.figures === undefined
      ? []
      : [editing === undefined || row.figures === NOTHING_YET ? row.figures : `Published: ${row.figures}`];
  const about = [...published, shows].join(" · ");
  const why = removed
    ? rows.retired.includes(row.number)
      ? `removed, ${row.number} retired`
      : "removed"
    : row.state === "added"
      ? "a new row"
      : undefined;
  return (
    <li className="grid grid-cols-1 items-center gap-4 border-t border-border py-5 wide:grid-cols-[minmax(0,1fr)_auto] wide:gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <span className={`type-label ${removed ? "text-muted line-through" : ""}`}>
          {removed ? <span className="sr-only">Removed: </span> : null}
          {name(row)}
        </span>
        {row.id === undefined ? null : (
          <code className={`type-label-mono break-all text-muted ${removed ? "line-through" : ""}`}>{row.id}</code>
        )}
        {removed ? null : (
          <span className="type-caption text-muted">{about.charAt(0).toUpperCase() + about.slice(1)}</span>
        )}
        {kinds.length === 0 ? null : (
          <div className="flex flex-wrap items-center gap-3">
            <Marks
              id={marksId}
              name={name(row)}
              setting="anonymous-row"
              kinds={kinds}
              rows={marking.rows}
              onOpenStrangers={marking.onOpenStrangers}
            />
            {why === undefined ? null : (
              <span id={`${marksId}-why`} className="type-caption text-muted">
                {why}
              </span>
            )}
          </div>
        )}
      </div>
      {editing === undefined ? null : removed ? (
        <button
          id={control("restore")}
          type="button"
          // Its marks, then what removing it did: "removed, 2 retired".
          aria-describedby={kinds.length > 0 ? `${marksId} ${marksId}-why` : undefined}
          aria-label={`Restore ${name(row)}`}
          onClick={() => {
            onFocusTo(control("remove"));
            editing.onRestore(row);
          }}
          className={`${BUTTON} justify-self-start`}
        >
          Restore
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <ToggleGroup
            label={`${name(row)} shows`}
            value={row.level}
            options={ROW_LEVELS}
            describedBy={kinds.length > 0 ? marksId : undefined}
            onChange={(level) => row.index !== undefined && editing.onEdit(levelEdits(row.index, level))}
            // Two by two below the wide breakpoint, as four pills don't fit one track on the narrowest phones.
            className="segment-track grid grid-cols-2 gap-1 justify-self-start rounded-lg p-1 wide:inline-flex wide:rounded-full"
          >
            {ROW_LEVELS.map((level) => (
              <TogglePill key={level} value={level}>
                {LEVEL_NAMES[level]}
              </TogglePill>
            ))}
          </ToggleGroup>
          <button
            id={control("remove")}
            type="button"
            aria-label={`Remove ${name(row)}`}
            onClick={() => {
              // A row the file as opened had stays, struck through, so focus moves to its Restore; a new one goes.
              if (row.state === "added") field.current?.focus();
              else onFocusTo(control("restore"));
              editing.onRemove(row);
            }}
            className={LINK}
          >
            Remove
          </button>
        </div>
      )}
    </li>
  );
}

/** The field adding a private repo by its ID, with the number it will get, or why it can't be added. */
function AddRow({
  rows,
  editing,
  field,
}: {
  readonly rows: Rows;
  readonly editing: RowsEditing;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | undefined>(undefined);
  // Each refusal counts, so the same one twice is a new alert, which a screen reader reads again.
  const [refusals, setRefusals] = useState(0);
  const ids = useId();
  const taken = rows.next === undefined ? 0 : rows.next - 1;
  const help =
    rows.next === undefined
      ? "Every number is taken or retired, so no row can be added."
      : taken === 0
        ? "It becomes Private project 1."
        : `It becomes ${anonymousLabel(rows.next)}: ${taken === 1 ? "number 1 is" : `numbers 1 to ${taken} are`} taken or retired, and a number is never used twice.`;
  return (
    <form
      className="flex flex-col gap-3 border-t border-border py-5"
      onSubmit={(event) => {
        event.preventDefault();
        const refused = editing.onAdd(typed);
        setProblem(refused);
        if (refused !== undefined) {
          setRefusals((n) => n + 1);
          return;
        }
        setTyped("");
        // Ready for another, as the Add button that was pressed has nothing more to do.
        field.current?.focus();
      }}
    >
      <label htmlFor={`${ids}-id`} className="type-label">
        Add a private repo by its ID
      </label>
      <div className="flex items-center gap-3">
        <input
          ref={field}
          id={`${ids}-id`}
          value={typed}
          placeholder="R_kgDO…"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={problem === undefined ? undefined : true}
          aria-describedby={problem === undefined ? `${ids}-help` : `${ids}-problem ${ids}-help`}
          onChange={(event) => {
            setTyped(event.currentTarget.value);
            setProblem(undefined);
          }}
          className={FIELD}
        />
        <button type="submit" className={`${BUTTON} shrink-0`}>
          Add row
        </button>
      </div>
      {problem === undefined ? null : (
        <p key={refusals} id={`${ids}-problem`} role="alert" className="type-label">
          {problem}
        </p>
      )}
      <p id={`${ids}-help`} className="type-caption text-muted">
        {help}
      </p>
    </form>
  );
}

/**
 * The GitHub CLI command listing the owner's private repos with their IDs, to copy. The login is the site's own, which
 * siteOf takes only in GitHub's login form, so it's safe in a shell line.
 */
export const listCommand = (login: string | undefined) =>
  `gh repo list ${login ?? "YOUR-LOGIN"} --visibility private --limit 1000 --json id,nameWithOwner --jq '.[] | .id + "  " + .nameWithOwner'`;

/** How to find a repo's ID: a card beside a pointer, folded away on a phone, or always where `folded`. */
export function FindId({ login, folded = false }: { readonly login: string | undefined; readonly folded?: boolean }) {
  const narrow = useMedia(NARROW_MEDIA) || folded;
  const command = listCommand(login);
  const [copied, setCopied] = useState<"idle" | "copied" | "select">("idle");
  const code = useRef<HTMLElement>(null);
  const heading = useId();
  const copy = () =>
    // Where the browser has no clipboard here (an insecure page, some embedded views), the call itself throws.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(command))
      .then(
        () => setCopied("copied"),
        () => {
          setCopied("select");
          const selection = window.getSelection();
          if (code.current !== null && selection !== null) selection.selectAllChildren(code.current);
        },
      );
  const body = (
    <div className="flex flex-col gap-3">
      <p className="type-caption text-muted">
        Run this where the GitHub CLI is signed in, then copy the ID of the repo to add. For an organization's repos,
        put its login in place of {login ?? "YOUR-LOGIN"}. Settings never sees what it prints.
      </p>
      <code
        ref={code}
        className="rounded-md border border-border bg-card p-4 type-label-mono break-all whitespace-pre-wrap text-text"
      >
        {command}
      </code>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void copy()} className={BUTTON}>
          Copy
        </button>
        <span role="status" className="type-caption text-muted">
          {copied === "copied"
            ? "Copied the command."
            : copied === "select"
              ? "Copying isn't allowed here: the command is selected, ready to copy."
              : ""}
        </span>
      </div>
    </div>
  );
  if (narrow)
    return (
      <details className="mb-5 rounded-lg border border-border p-4">
        <summary className={`${TOUCH} cursor-pointer type-label`}>How to find a repo's ID</summary>
        <div className="pt-3">{body}</div>
      </details>
    );
  return (
    <section aria-labelledby={heading} className="mb-5 flex flex-col gap-3 rounded-lg border border-border p-5">
      <h3 id={heading} className="type-label">
        Find a private repo's ID
      </h3>
      {body}
    </section>
  );
}
