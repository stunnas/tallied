// What strangers see's Cards tab draws the profile card small, now and after you save, as the approved board does: its
// total and the line under it, from the same figures as the Overview, each part a change reaches outlined in its
// mark's color, with a caption that names every part and mark, so nothing is told by its color alone.
import type { DataFile } from "@tallied/core";
import { LABEL } from "./classes.ts";
import { EDGE } from "./settings-mark.tsx";
import type { MarkKind } from "./settings-marks.ts";
import { profileOutlines, type StrangerRow } from "./settings-strangers.ts";
import { hero } from "./stats.ts";

/**
 * The profile card, now and after you save, drawn small as the card lays out its total and the line under it. After
 * you save shows the same figures with each part a change reaches outlined in its mark's color: the run works out the
 * new figures, so the page doesn't guess them.
 */
export function ProfilePreview({
  file,
  rows,
  owner,
}: {
  readonly file: DataFile;
  readonly rows: readonly StrangerRow[];
  readonly owner: string | undefined;
}) {
  const figures = hero(file);
  const { total, line, caption } = profileOutlines(rows);
  const login = owner === undefined ? "you" : `@${owner}`;
  // A part a change reaches is outlined in its first mark's color (MARK_ORDER's first); the caption names every mark.
  // Every part keeps a border, transparent when unmarked, so an outline doesn't move the card's text.
  const outlined = (kind: MarkKind | undefined) =>
    kind === undefined ? "border border-transparent" : `rounded-sm border border-dashed ${EDGE[kind]}`;
  const card = (after: boolean) => (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-4">
      <span className="min-w-0 break-words type-label-mono text-muted">{login} · past year</span>
      <span className={`self-start px-1 type-figure-large text-text ${outlined(after ? total : undefined)}`}>
        {figures.commits}
      </span>
      <span className="type-caption text-muted">{figures.commits === "1" ? "commit" : "commits"} in the past year</span>
      <span
        className={`min-w-0 self-start break-words px-1 type-label-mono text-muted ${outlined(after ? line : undefined)}`}
      >
        {figures.repos}
      </span>
    </div>
  );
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
        <figure aria-describedby="profile-preview-caption" className="flex min-w-0 flex-col gap-2">
          <figcaption className={LABEL}>After you save</figcaption>
          {card(true)}
        </figure>
      </div>
      <p id="profile-preview-caption" className="type-caption text-muted">
        {caption}
      </p>
    </section>
  );
}
