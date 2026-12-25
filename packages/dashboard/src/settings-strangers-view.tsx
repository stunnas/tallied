// What strangers see, Settings' last section (settings-strangers.ts works out its rows): a tab per output, each a table
// of what it publishes now and, with a draft open, after the draft is saved, with each change's mark; Everything or
// Changes only; the line saying a repo changed visibility since the last publish, with Show to filter to the rows it
// touches; and what's never published. Signed out it's read-only, with a notice saying whose page it is.

import type { DataFile } from "@tallied/core";
import { type KeyboardEvent, useRef, useState } from "react";
import { LABEL } from "./classes.ts";
import { pill } from "./pill.ts";
import { EDGE, MarkChip } from "./settings-mark.tsx";
import type { MarkKind } from "./settings-marks.ts";
import {
  changedIn,
  NEVER_PUBLISHED,
  OUTPUT_NAMES,
  OUTPUTS,
  type Output,
  rowChanged,
  SAME,
  type StrangerRow,
  visibilityLine,
} from "./settings-strangers.ts";
import { hero } from "./stats.ts";
import { tabFor } from "./tabs.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

type Filter = "everything" | "changes";

const INFO = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    className="mt-1 size-4 shrink-0 text-accent"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
  >
    <circle cx="8" cy="8" r="6.2" />
    <path d="M8 7.2v4M8 4.8v.1" />
  </svg>
);

export function Strangers({
  file,
  rows,
  editing,
  owner,
}: {
  readonly file: DataFile;
  readonly rows: readonly StrangerRow[];
  /** Whether a draft is open: only then is there an After you save column, and Changes only. */
  readonly editing: boolean;
  /** The page's owner, for the signed-out notice; undefined off github.io. */
  readonly owner: string | undefined;
}) {
  const [output, setOutput] = useState<Output>("data");
  const [filter, setFilter] = useState<Filter>("everything");
  const [onlyVisibility, setOnlyVisibility] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const line = visibilityLine(file);
  const at = OUTPUTS.indexOf(output);
  const onKey = (event: KeyboardEvent) => {
    const next = tabFor(event.key, at, OUTPUTS.length);
    if (next === undefined) return;
    event.preventDefault();
    const to = OUTPUTS[next];
    if (to === undefined) return;
    setOutput(to);
    tabs.current[next]?.focus();
  };
  const changes = editing && filter === "changes";
  const shown = rows.filter(
    (row) => row.output === output && (!changes || rowChanged(row)) && (!onlyVisibility || row.visibility === true),
  );
  // One grid for the header and every row (each a subgrid of it), so the Mark column can fit its widest chip and
  // the other columns share what's left.
  const columns = editing
    ? "wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
    : "wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]";
  const panelId = "strangers-panel";
  return (
    <div className="flex flex-col gap-5">
      <p className="type-body text-muted">
        {editing
          ? "Everything your page publishes: as the last run published it, or as tallied.yml says for what the data file doesn't carry, and as your draft would after you save."
          : "Everything your page publishes, as the last run published it."}
      </p>
      {editing ? null : (
        <p className="flex gap-3 rounded-lg border border-border bg-card p-4 type-label">
          {INFO}
          <span>
            {owner === undefined
              ? "This is what this page publishes. Only its owner can change it."
              : `This is what @${owner}'s page publishes. Only @${owner} can change it.`}
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Output" className="-m-2 flex flex-wrap gap-3 p-2" onKeyDown={onKey}>
          {OUTPUTS.map((each, i) => {
            const count = changedIn(rows, each);
            return (
              <button
                key={each}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`strangers-tab-${each}`}
                aria-selected={each === output}
                aria-controls={panelId}
                tabIndex={each === output ? 0 : -1}
                className={`${pill(each === output)} inline-flex items-center gap-3`}
                onClick={() => setOutput(each)}
              >
                {OUTPUT_NAMES[each].name}
                {editing ? (
                  // The count with its word to a screen reader ("Data file 1 change"), and as a number to the eye.
                  <span className="type-label-mono">
                    {count}
                    <span className="sr-only">{count === 1 ? " change" : " changes"}</span>
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {editing ? (
          <ToggleGroup
            label="Which rows"
            value={filter}
            options={["everything", "changes"] as const}
            onChange={setFilter}
            className="segment-track inline-flex gap-1 rounded-full p-1"
          >
            <TogglePill value="everything">Everything</TogglePill>
            <TogglePill value="changes">Changes only</TogglePill>
          </ToggleGroup>
        ) : null}
      </div>
      {line === undefined ? null : (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 type-label">
          {INFO}
          <p className="min-w-0 flex-1 break-words">{line}</p>
          {/* A toggle with one name: pressed, only the rows the change touches are listed. */}
          <button
            type="button"
            aria-pressed={onlyVisibility}
            aria-label="Show only the rows it touches"
            className="glass inline-flex min-h-touch shrink-0 cursor-pointer items-center rounded-full border-border px-3 py-2 type-label text-text aria-pressed:bg-text aria-pressed:text-page wide:min-h-0"
            onClick={() => setOnlyVisibility((now) => !now)}
          >
            Show
          </button>
        </div>
      )}
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`strangers-tab-${output}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a Tab stop, as the tabs pattern asks of a panel that may hold no control.
        tabIndex={0}
        className="flex flex-col gap-3"
      >
        <h3 className="flex flex-wrap items-baseline gap-3">
          <span className="type-title">{OUTPUT_NAMES[output].name}</span>
          <span className="type-label-mono text-muted">{OUTPUT_NAMES[output].where} · public</span>
        </h3>
        {shown.length === 0 ? (
          <div className="flex flex-col gap-2 border-t border-border py-5">
            <p className="type-label">
              {onlyVisibility ? "No rows here show that change." : "No changes in your draft yet."}
            </p>
            {onlyVisibility ? null : (
              <p className="type-caption text-muted">
                Change a setting and it shows here, with what it would newly publish. Everything shows what your page
                publishes now.
              </p>
            )}
          </div>
        ) : (
          // A list, not a table: on a phone each row stacks, which a table element styled so would lose its meaning
          // in some browsers. Each cell says what it is to a screen reader, so the header row is for the eye only.
          <div className={`grid grid-cols-1 wide:gap-x-4 ${columns}`}>
            <div aria-hidden="true" className="col-span-full hidden pb-2 wide:grid wide:grid-cols-subgrid">
              <span className={LABEL}>Published</span>
              <span className={LABEL}>Now</span>
              {editing ? (
                <>
                  <span className={LABEL}>After you save</span>
                  <span className={LABEL}>Mark</span>
                </>
              ) : null}
            </div>
            <ul
              aria-label={`What the ${OUTPUT_NAMES[output].name.toLowerCase()} publishes`}
              className="col-span-full grid grid-cols-1 wide:grid-cols-subgrid"
            >
              {shown.map((row) => (
                <li
                  key={row.what}
                  className="col-span-full grid grid-cols-1 gap-y-2 border-t border-border py-4 wide:grid-cols-subgrid"
                >
                  <span className="min-w-0 break-words type-label">{row.what}</span>
                  {/* On a phone, Now and After share a line, "Counted → Left out", and an unchanged After is left
                      to a screen reader; past the wide breakpoint each is its own column. */}
                  <span className="flex min-w-0 flex-wrap gap-x-2 break-words type-label wide:contents">
                    <span className="min-w-0 break-words text-muted">
                      <span className="sr-only">Now: </span>
                      {row.now}
                    </span>
                    {editing ? (
                      <>
                        {row.after === SAME ? null : (
                          <span aria-hidden="true" className="text-muted wide:hidden">
                            →
                          </span>
                        )}
                        <span
                          className={
                            row.after === SAME ? "sr-only text-muted wide:not-sr-only" : "min-w-0 break-words text-text"
                          }
                        >
                          <span className="sr-only">After you save: </span>
                          {row.after}
                        </span>
                      </>
                    ) : null}
                  </span>
                  {editing ? (
                    <span className="flex flex-wrap gap-2 empty:hidden">
                      {row.marks.map((kind) => (
                        <MarkChip key={kind} kind={kind} />
                      ))}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
        {output === "cards" && editing && !onlyVisibility ? (
          <ProfilePreview file={file} rows={rows} owner={owner} />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <span className={LABEL}>Never published</span>
        <ul className="flex flex-wrap gap-2">
          {NEVER_PUBLISHED.map((each) => (
            <li key={each} className="rounded-full bg-card px-3 py-2 type-label">
              {each}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The profile card, now and after you save, drawn small as the card lays out its total and the line under it. After
 * you save shows the same figures with each part a change reaches outlined in its mark's color: the run works out the
 * new figures, so the page doesn't guess them.
 */
function ProfilePreview({
  file,
  rows,
  owner,
}: {
  readonly file: DataFile;
  readonly rows: readonly StrangerRow[];
  readonly owner: string | undefined;
}) {
  const figures = hero(file);
  const markOf = (what: string): MarkKind | undefined =>
    rows.find((row) => row.output === "cards" && row.what === what)?.marks[0];
  const total = markOf("Profile card's total");
  const line = markOf("Line under the total");
  const login = owner === undefined ? "you" : `@${owner}`;
  const outlined = (kind: MarkKind | undefined) =>
    kind === undefined ? "border border-transparent" : `rounded-sm border border-dashed ${EDGE[kind]}`;
  const card = (after: boolean) => (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-4">
      <span className="type-label-mono text-muted">{login} · past year</span>
      <span
        className={`self-start px-1 type-figure-large text-text ${after ? outlined(total) : "border border-transparent"}`}
      >
        {figures.commits}
      </span>
      <span className="type-caption text-muted">commits in the past year</span>
      <span
        className={`self-start px-1 type-label-mono text-muted ${after ? outlined(line) : "border border-transparent"}`}
      >
        {figures.repos}
      </span>
    </div>
  );
  const changed = [total === undefined ? [] : ["the total"], line === undefined ? [] : ["the line under it"]].flat();
  return (
    <section aria-labelledby="profile-preview" className="flex flex-col gap-3 pt-3">
      <h4 id="profile-preview" className="sr-only">
        The profile card, now and after you save
      </h4>
      <div className="grid grid-cols-1 gap-4 wide:grid-cols-2">
        <figure className="flex min-w-0 flex-col gap-2">
          <figcaption className={LABEL}>Profile card now</figcaption>
          {card(false)}
        </figure>
        <figure className="flex min-w-0 flex-col gap-2">
          <figcaption className={LABEL}>After you save</figcaption>
          {card(true)}
        </figure>
      </div>
      <p className="type-caption text-muted">
        {changed.length === 0
          ? "Your draft doesn't change the profile card."
          : `Outlined: ${changed.join(" and ")}, which your draft changes. The next run works out the new figures.`}
      </p>
    </section>
  );
}
