// What Review and save shows before saving: the changes in words first (settings-summary.ts), then tallied.yml's
// lines (settings-diff.ts, laid out by settings-diff-rows.ts), in one column or side by side, with only the changes and
// a few lines around them or the whole file. Within a changed line only the words that changed are marked, as deleted
// or inserted text. Every change is marked by sign and by name, not by colour alone. Side by side needs a wide screen
// (the wide breakpoint): narrower, the lines stay in one column whichever is chosen, and a long line wraps. The lines'
// box is a named region a keyboard can reach at every width, so on a wide screen, where long lines don't wrap, one
// that runs past its edge can be scrolled to.
import { useMemo, useState } from "react";
import { type DiffLine, diffParts } from "./settings-diff.ts";
import { type Cell, type Segment, splitRows, type UnifiedRow, unifiedRows } from "./settings-diff-rows.ts";
import { MarkChip } from "./settings-mark.tsx";
import { byKind, type Mark } from "./settings-marks.ts";
import type { Change } from "./settings-summary.ts";
import { ToggleGroup, TogglePill } from "./ui/toggle-group.tsx";

type Layout = "unified" | "split";
type Scope = "changes" | "whole";

const KIND_NAME = { added: "Added: ", removed: "Removed: ", same: "" } as const;
const SIGN = { added: "+", removed: "−", same: "" } as const;
const ROW = { added: "bg-accent-soft text-text", removed: "text-text", same: "text-muted" } as const;

/** A line's text: the words that changed marked, and a removed line with nothing marked struck through whole. */
function Text({ kind, segments }: { readonly kind: DiffLine["kind"]; readonly segments: readonly Segment[] }) {
  const marked = segments.some((segment) => segment.changed);
  return (
    <span className={`min-w-0 break-words ${kind === "removed" && !marked ? "line-through" : ""}`}>
      <span className="sr-only">{KIND_NAME[kind]}</span>
      {segments.length === 0 || (segments.length === 1 && segments[0]?.text === "") ? " " : null}
      {segments.map((segment, index) =>
        segment.changed && kind === "added" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a line's segments are rebuilt whole each time.
          <ins key={index} className="rounded-sm bg-accent text-page">
            {segment.text}
          </ins>
        ) : segment.changed ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: a line's segments are rebuilt whole each time.
          <del key={index} className="mark-removed rounded-sm">
            {segment.text}
          </del>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: a line's segments are rebuilt whole each time.
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}

const LineNumber = ({ value }: { readonly value: number | undefined }) => (
  <span aria-hidden="true" className="w-7 shrink-0 text-right text-muted">
    {value ?? ""}
  </span>
);

function UnifiedLine({ row }: { readonly row: UnifiedRow }) {
  return (
    <li className={`flex gap-3 whitespace-pre-wrap px-5 wide:whitespace-pre ${ROW[row.kind]}`}>
      <LineNumber value={row.before} />
      <LineNumber value={row.after} />
      <span aria-hidden="true" className="w-4 shrink-0">
        {SIGN[row.kind]}
      </span>
      <Text kind={row.kind} segments={row.segments} />
    </li>
  );
}

function Side({
  cell,
  label,
  echo = false,
}: {
  readonly cell: Cell | undefined;
  readonly label: string;
  /** The same kept line the other side shows: hidden from a screen reader, so it isn't read twice. */
  readonly echo?: boolean;
}) {
  if (cell === undefined)
    return (
      <div className="bg-page px-5">
        <span className="sr-only">{label}: nothing</span>
      </div>
    );
  return (
    <div aria-hidden={echo || undefined} className={`flex gap-3 whitespace-pre px-5 ${ROW[cell.kind]}`}>
      <LineNumber value={cell.number} />
      <span aria-hidden="true" className="w-4 shrink-0">
        {SIGN[cell.kind]}
      </span>
      <Text kind={cell.kind} segments={cell.segments} />
    </div>
  );
}

const foldedText = (count: number) => (count === 1 ? "1 unchanged line" : `${count} unchanged lines`);

function Summary({ changes }: { readonly changes: readonly Change[] }) {
  // A draft that changes nothing Settings shows still changes the file: that's one change, which the lines show.
  const count = Math.max(changes.length, 1);
  return (
    <section
      aria-labelledby="review-summary"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5"
    >
      <h3 id="review-summary" className="type-label text-muted">
        {count === 1 ? "1 change" : `${count} changes`}
      </h3>
      <ul className="flex flex-col gap-3">
        {changes.map((change, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: the list is rebuilt whole from the draft each time.
            key={index}
            className="flex flex-wrap items-center gap-3 type-body"
          >
            <span className="min-w-0 break-words">{change.name}</span>
            {change.from === undefined ? <span className="text-muted">Added</span> : null}
            {change.from !== undefined ? (
              <del className="mark-removed min-w-0 break-all rounded-sm px-2 type-label-mono">
                <span className="sr-only">was </span>
                {change.from}
              </del>
            ) : null}
            {change.from !== undefined && change.to !== undefined ? (
              <span aria-hidden="true" className="text-muted">
                →
              </span>
            ) : null}
            {change.to !== undefined ? (
              <span className="min-w-0 break-all rounded-sm bg-accent-soft px-2 type-label-mono text-accent-ink">
                <span className="sr-only">{change.from === undefined ? "" : "now "}</span>
                {change.to}
              </span>
            ) : (
              <span className="text-muted">Removed</span>
            )}
          </li>
        ))}
        {changes.length === 0 ? (
          <li className="type-body text-muted">
            This changes nothing Settings shows. The lines below show what changes.
          </li>
        ) : null}
      </ul>
    </section>
  );
}

/**
 * The draft's marked changes, grouped by mark: what waits for approval after the merge, what shows more and what shows
 * less on the next run, each by Settings' names and places only.
 */
function MarkedChanges({ marks }: { readonly marks: readonly Mark[] }) {
  const groups = byKind(marks);
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="review-marks" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <h3 id="review-marks" className="type-label text-muted">
        What strangers will see
      </h3>
      {groups.map((group) => (
        <div key={group.kind} className="flex flex-col gap-3">
          <h4 className="flex">
            <MarkChip kind={group.kind} />
          </h4>
          <ul className="flex flex-col gap-2 type-body">
            {group.marks.map((mark) => (
              <li key={mark.text} className="min-w-0 break-words">
                {mark.text}
              </li>
            ))}
          </ul>
          {group.kind === "waits" ? (
            <p className="type-caption text-muted">
              The next run holds these until you approve them with Approve and run, on the Overview.
            </p>
          ) : group.kind === "less" ? (
            <p className="type-caption text-muted">
              Past days' files keep what they published, in the tallied branch's history and wherever they were copied.
            </p>
          ) : (
            <p className="type-caption text-muted">The next run publishes these without asking.</p>
          )}
        </div>
      ))}
    </section>
  );
}

export function Review({
  lines,
  changes,
  marks = [],
}: {
  /** tallied.yml as opened against the draft, line by line. */
  readonly lines: readonly DiffLine[];
  /** The settings Settings shows that the draft changes, in words; empty when it changes none of them. */
  readonly changes: readonly Change[];
  /** The draft's marked changes (settings-marks.ts). */
  readonly marks?: readonly Mark[];
}) {
  const [layout, setLayout] = useState<Layout>("unified");
  const [scope, setScope] = useState<Scope>("changes");
  // Each run's rows, both layouts, worked out once per run and scope rather than on every render: a narrow screen
  // shows one column even with Split chosen, so Split needs both.
  const parts = useMemo(
    () =>
      diffParts(lines, scope === "whole" ? Number.POSITIVE_INFINITY : undefined).map((part) =>
        "folded" in part ? part : { unified: unifiedRows(part.lines), split: splitRows(part.lines) },
      ),
    [lines, scope],
  );
  const unified = (
    <ol className="flex flex-col type-label-mono wide:min-w-max">
      {parts.map((part, index) =>
        "folded" in part ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt whole from the same text each time.
          <li key={index} className="px-5 py-2 text-muted">
            {foldedText(part.folded)}
          </li>
        ) : (
          part.unified.map((row, rowIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are rebuilt whole from the same text each time.
            <UnifiedLine key={`${index} ${rowIndex}`} row={row} />
          ))
        ),
      )}
    </ol>
  );
  const split = (
    <ol className="flex min-w-max flex-col type-label-mono">
      {parts.map((part, index) =>
        "folded" in part ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt whole from the same text each time.
          <li key={index} className="px-5 py-2 text-muted">
            {foldedText(part.folded)}
          </li>
        ) : (
          part.split.map((row, rowIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are rebuilt whole from the same text each time.
            <li key={`${index} ${rowIndex}`} className="grid grid-cols-2">
              <Side cell={row.before} label="As opened" />
              <Side cell={row.after} label="Your draft" echo={row.after?.kind === "same"} />
            </li>
          ))
        ),
      )}
    </ol>
  );
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <MarkedChanges marks={marks} />
      <Summary changes={changes} />
      <div className="flex flex-wrap gap-3">
        <div className="hidden wide:flex">
          <ToggleGroup
            label="Show the lines"
            value={layout}
            options={["unified", "split"] as const}
            onChange={setLayout}
            className="segment-track inline-flex gap-1 rounded-full p-1"
          >
            <TogglePill value="unified">Unified</TogglePill>
            <TogglePill value="split">Split</TogglePill>
          </ToggleGroup>
        </div>
        <ToggleGroup
          label="How much of the file"
          value={scope}
          options={["changes", "whole"] as const}
          onChange={setScope}
          className="segment-track inline-flex gap-1 rounded-full p-1"
        >
          <TogglePill value="changes">Changes only</TogglePill>
          <TogglePill value="whole">Whole file</TogglePill>
        </ToggleGroup>
      </div>
      <section
        aria-label="Changed lines of tallied.yml"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the lines' box is reachable by Tab, so a keyboard can scroll it where long lines don't wrap.
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-border bg-card py-3"
      >
        {layout === "split" ? (
          <>
            <div className="wide:hidden">{unified}</div>
            <div className="hidden wide:block">{split}</div>
          </>
        ) : (
          unified
        )}
      </section>
    </div>
  );
}
