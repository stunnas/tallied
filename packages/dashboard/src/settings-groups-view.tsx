// Groups (settings-groups.ts works it out): which repos count together, each group with its own row in the data file.
// On a draft, the groups are a list beside one panel, the selected group's: its label, its sources as checkboxes, its
// repos (a public repo by owner/name, checked on GitHub, and a private one by its ID, with the command that lists them),
// its own Count repos you don't own, and Remove, which says how many extra cards that count the group go with it. A
// group the last run held for approval, or one the draft makes wait, says so, with a way to Approve and run. Below the
// wide breakpoint the panel sits under the list. Signed out, each group's label and the commits the last publish
// counted for it, never a repo's ID or which repos a private group holds.
import type { DataFile, ResolvedConfig } from "@tallied/core";
import { type ReactNode, useId, useRef, useState } from "react";
import { BUTTON, FIELD, LABEL, TOUCH } from "./classes.ts";
import type { RepoCheck } from "./github-api.ts";
import { AddField } from "./settings-add-field.tsx";
import {
  addGroupEdits,
  addRepoEdits,
  countEdits,
  type DraftGroups,
  type GroupStatus,
  groupStatuses,
  MAX_GROUPS,
  membersText,
  newLabel,
  publishedGroups,
  removeGroupEdits,
  removeRepoEdits,
  renameEdits,
  repoProblem,
  repoTyped,
  type ShownGroup,
  sourceEdits,
} from "./settings-groups.ts";
import { NAMES, plural } from "./settings-labels.ts";
import { Marks } from "./settings-mark.tsx";
import { kindsFor } from "./settings-marks.ts";
import { FindId } from "./settings-rows-view.tsx";
import { Lead, type Marking, type OnEdit } from "./settings-sections.tsx";
import { Switch } from "./ui/switch.tsx";

/** What the Groups section's controls do; undefined signed out, where nothing changes. */
export interface GroupsEditing {
  readonly onEdit: OnEdit;
  /** Asks GitHub whether a repo by this owner/name is public. */
  readonly checkRepo: (name: string) => Promise<RepoCheck>;
  /** The owner's login, from the site's address, for the command that lists their private repos. */
  readonly login: string | undefined;
}

const LINK = `${TOUCH} cursor-pointer px-3 type-label text-muted underline underline-offset-(--spacing-2)`;

/** What the rule about one private repo says, beside the panel. */
const RULE =
  "A group whose only active repo is private waits for your approval, since its row would be that repo's own figures. Settings can't see activity, so before a run it marks a group only when its one repo, by its ID, is new to it. The run checks the rest, and Settings and the Overview show any it held.";

export function Groups({
  file,
  draft,
  opened,
  sources,
  scoped,
  marking,
  editing,
}: {
  readonly file: DataFile;
  /** The draft's groups; undefined signed out. */
  readonly draft: DraftGroups | undefined;
  /** The groups as tallied.yml was opened; undefined signed out. */
  readonly opened: DraftGroups | undefined;
  /** The sources' labels and secrets, which a group can tick. */
  readonly sources: readonly { readonly label: string; readonly secret: string }[];
  /** The extra cards, which follow a group renamed or go with one removed. */
  readonly scoped: ResolvedConfig["cards"]["scoped"];
  readonly marking: Marking;
  readonly editing: GroupsEditing | undefined;
}) {
  if (draft === undefined || opened === undefined || editing === undefined) return <Published file={file} />;
  return (
    <Editing
      file={file}
      draft={draft}
      opened={opened}
      sources={sources}
      scoped={scoped}
      marking={marking}
      editing={editing}
    />
  );
}

/** Signed out: each published group, with its year's commits, or that it waits for approval. */
function Published({ file }: { readonly file: DataFile }) {
  const groups = publishedGroups(file);
  return (
    <>
      <Lead>The groups this site counts together, as its last publish says.</Lead>
      {groups.length === 0 ? (
        <p className="border-t border-border py-5 type-caption text-muted">
          One group, All, holds every source: the file lists no others.
        </p>
      ) : (
        <ul aria-label="Groups" className="flex flex-col">
          {groups.map((group) => (
            <li
              key={group.label}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-5 border-t border-border py-4"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="type-label">{group.label}</span>
                {group.held ? (
                  <span className="type-caption text-muted">
                    No figures published yet: it waits for the owner's approval
                  </span>
                ) : null}
              </span>
              <span className="type-label-mono text-muted">
                {group.commits === undefined ? "" : plural(group.commits, "commit")}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
        <p className="type-label">Sign in to change groups</p>
        <p className="type-caption text-muted">
          Signed out, Settings shows only what tallied.json publishes: each group's label and figures, never a repo's ID
          or which repos a private group holds.
        </p>
      </div>
    </>
  );
}

/** On a draft: the list, the selected group's panel, and the rule about one private repo. */
function Editing({
  file,
  draft,
  opened,
  sources,
  scoped,
  marking,
  editing,
}: {
  readonly file: DataFile;
  readonly draft: DraftGroups;
  readonly opened: DraftGroups;
  readonly sources: readonly { readonly label: string; readonly secret: string }[];
  readonly scoped: ResolvedConfig["cards"]["scoped"];
  readonly marking: Marking;
  readonly editing: GroupsEditing;
}) {
  const groups = draft.groups;
  const statuses = groupStatuses(groups, opened.groups, file, scoped);
  const [picked, setPicked] = useState(0);
  const selected = Math.min(picked, groups.length - 1);
  const group = groups[selected];
  const status = statuses[selected];
  const panel = useRef<HTMLElement>(null);
  const listId = useId();
  const add = () => {
    editing.onEdit(addGroupEdits(draft, newLabel(groups), sources[0]?.label ?? ""));
    setPicked(draft.implicit ? 1 : groups.length);
    panel.current?.focus();
  };
  return (
    <>
      <Lead>
        Groups decide which repos count together. Each gets its own row in the data file. A new group starts with your
        first source, as a group needs a source or a repo.
      </Lead>
      <div className="grid grid-cols-1 items-start gap-6 wide:grid-cols-[minmax(0,var(--container-group-list))_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <ul id={listId} aria-label="Your groups" className="flex flex-col gap-2">
            {groups.map((each, i) => (
              <GroupItem
                // biome-ignore lint/suspicious/noArrayIndexKey: a group is edited by its place in the list, which is its key
                key={i}
                group={each}
                status={statuses[i]}
                selected={i === selected}
                implicit={draft.implicit}
                marking={marking}
                onPick={() => {
                  setPicked(i);
                  panel.current?.focus();
                }}
              />
            ))}
          </ul>
          <div className="flex items-center gap-4">
            <button
              type="button"
              aria-disabled={groups.length >= MAX_GROUPS}
              onClick={() => (groups.length >= MAX_GROUPS ? undefined : add())}
              className={BUTTON}
            >
              Add a group
            </button>
            <span className="type-caption text-muted">
              {groups.length} of {MAX_GROUPS}
            </span>
          </div>
        </div>
        <section
          ref={panel}
          tabIndex={-1}
          aria-label={group === undefined ? "Group" : `Group ${group.label}`}
          className="flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-card p-5"
        >
          {group === undefined || status === undefined ? null : (
            <Panel
              // A group's panel starts again when another is picked, so its fields and Remove's question don't carry over.
              key={selected}
              index={selected}
              group={group}
              status={status}
              groups={groups}
              implicit={draft.implicit}
              sources={sources}
              scoped={scoped}
              marking={marking}
              editing={editing}
              onRemoved={() => {
                setPicked(Math.max(0, selected - 1));
                panel.current?.focus();
              }}
            />
          )}
        </section>
      </div>
      <div className="mt-6 flex flex-col gap-2 rounded-lg border border-border p-5">
        <p className="type-label">Groups with one private repo</p>
        <p className="type-caption text-muted">{RULE}</p>
      </div>
    </>
  );
}

/** A group's marks, by its label, as the marks carry it. */
const marksFor = (marking: Marking, label: string) =>
  kindsFor(
    marking.marks.filter((mark) => mark.item === `group:${label}`),
    ["groups", "private-group"],
  );

/** One group in the list: its label, its members and its marks, as a button that opens its panel. */
function GroupItem({
  group,
  status,
  selected,
  implicit,
  marking,
  onPick,
}: {
  readonly group: ShownGroup;
  readonly status: GroupStatus | undefined;
  readonly selected: boolean;
  readonly implicit: boolean;
  readonly marking: Marking;
  readonly onPick: () => void;
}) {
  const kinds = marksFor(marking, group.label);
  const line = [
    implicit ? "Every source" : membersText(group),
    ...(status?.renamedFrom === undefined ? [] : [`was ${status.renamedFrom}`]),
    ...(status?.held ? ["Held · waits for approval"] : []),
    ...(kinds.length > 0 ? [plural(kinds.length, "mark")] : []),
  ].join(" · ");
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onPick}
        className={`flex min-h-touch w-full cursor-pointer flex-col items-start gap-1 rounded-lg border px-4 py-3 text-left ${selected ? "border-accent bg-accent-soft" : "border-border bg-card"}`}
      >
        <span className="type-label">{group.label}</span>
        <span className="type-caption text-muted">{line}</span>
      </button>
    </li>
  );
}

/** The selected group's panel. */
function Panel({
  index,
  group,
  status,
  groups,
  implicit,
  sources,
  scoped,
  marking,
  editing,
  onRemoved,
}: {
  readonly index: number;
  readonly group: ShownGroup;
  readonly status: GroupStatus;
  readonly groups: readonly ShownGroup[];
  readonly implicit: boolean;
  readonly sources: readonly { readonly label: string; readonly secret: string }[];
  readonly scoped: ResolvedConfig["cards"]["scoped"];
  readonly marking: Marking;
  readonly editing: GroupsEditing;
  readonly onRemoved: () => void;
}) {
  const ids = useId();
  const kinds = marksFor(marking, group.label);
  const marksId = `${ids}-marks`;
  const adder = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const removal = removeGroupEdits(index, groups, scoped);
  // While the file lists no groups, All holds every source and can't be changed until a group is added.
  if (implicit)
    return (
      <>
        <p className="type-heading">{group.label}</p>
        <p className="type-caption text-muted">
          While your tallied.yml lists no groups, one group, All, holds every source. Add a group to list them: All is
          written out first, with every source, so your totals stay as they are.
        </p>
      </>
    );
  return (
    <>
      {status.held ? (
        <Notice title="Held · waits for approval" kind="waits">
          The last run held it: its only active repo is private, so it's listed with no figures. Approve and run, on the
          Overview, publishes it with everything else that waits. Another private repo becoming its only active one
          waits again.
          <span>
            <a href="#overview" className={BUTTON}>
              Open Approve and run
            </a>
          </span>
        </Notice>
      ) : null}
      {status.waits === "renamed" ? (
        <Notice title={`Waits for approval · renamed from ${status.renamedFrom}`} kind="waits">
          You approved {status.renamedFrom} with its one private repo. The approval holds the label too, so the new name
          waits for one more approval.
        </Notice>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <LabelField
          index={index}
          label={group.label}
          describedBy={kinds.length > 0 ? marksId : undefined}
          onRename={(to) => editing.onEdit(renameEdits(index, group.label, to, scoped))}
        />
        {removal === undefined ? null : (
          <RemoveGroup
            group={group}
            cards={status.cards}
            onRemove={() => {
              onRemoved();
              editing.onEdit(removal);
            }}
          />
        )}
      </div>
      {kinds.length > 0 ? (
        <Marks
          id={marksId}
          name={`Group ${group.label}`}
          setting="groups"
          kinds={kinds}
          rows={marking.rows}
          onOpenStrangers={marking.onOpenStrangers}
        />
      ) : null}
      {status.renamedFrom !== undefined && status.cards > 0 ? (
        <p className="type-caption">
          {status.cards === 1
            ? "1 extra card counts this group: it follows the new name."
            : `${status.cards} extra cards count this group: they follow the new name.`}
        </p>
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className={`${LABEL} mb-2`}>Sources</legend>
        {sources.map((source) => (
          <label key={source.label} className="flex min-h-touch cursor-pointer items-center gap-3 wide:min-h-6">
            <input
              type="checkbox"
              checked={group.sources.includes(source.label)}
              onChange={(event) => editing.onEdit(sourceEdits(index, group, source.label, event.currentTarget.checked))}
              className="size-6 shrink-0 cursor-pointer accent-action-fill"
            />
            <span className="type-label">{source.label}</span>
            <code className="type-label-mono text-muted">{source.secret}</code>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-2">
        <p className={LABEL}>Repos</p>
        {group.repos.length === 0 ? (
          <p className="type-caption text-muted">None but its sources'</p>
        ) : (
          <ul aria-label={`Repos in ${group.label}`} className="flex flex-col">
            {group.repos.map((repo, at) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: a repo is edited by its place in the list, which is its key
                key={at}
                className="flex items-center justify-between gap-4 border-t border-border py-2"
              >
                <span className="flex min-w-0 flex-col">
                  <code className="break-all type-label-mono">{repo}</code>
                  <span className="type-caption text-muted">
                    {repoTyped(repo).kind === "id" ? "By its ID" : "Public, by name"}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${repoTyped(repo).kind === "id" ? `repo ${at + 1}` : repo} from ${group.label}`}
                  onClick={() => {
                    if (at === group.repos.length - 1) adder.current?.focus();
                    editing.onEdit(removeRepoEdits(index, at));
                  }}
                  className={LINK}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AddField
        label={`Add a repo to ${group.label}`}
        placeholder="owner/name, or an ID"
        button="Add"
        help="A public repo by owner/name, checked on GitHub; a private repo only by its ID."
        status={asking ? "Asking GitHub about it" : ""}
        field={adder}
        onAdd={async (typed) => {
          const refused = repoProblem(typed, group);
          if (refused !== undefined) return refused;
          const read = repoTyped(typed);
          if (read.kind === "neither") return undefined;
          if (read.kind === "name") {
            setAsking(true);
            const checked = await editing.checkRepo(read.repo).finally(() => setAsking(false));
            if (checked.state === "none") return "Not found or not public: if it's private, add it by ID.";
            if (checked.state === "private") return "That repo is private: add it by its ID, so its name stays out.";
          }
          editing.onEdit(addRepoEdits(index, group, read.repo));
          return undefined;
        }}
      />
      <FindId login={editing.login} folded />
      <div className="flex items-start justify-between gap-4 border-t border-border pt-4">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="type-label">{NAMES.countReposYouDontOwn}</span>
          <span className="type-caption text-muted">
            {group.sources.length === 0
              ? "Needs a source in this group: tick one above first."
              : group.countReposYouDontOwn === undefined
                ? "Your work in repos no source owns, as the file's own setting says until you set it here."
                : "Your work in repos no source owns."}
          </span>
        </span>
        <Switch
          label={`${NAMES.countReposYouDontOwn}, ${group.label}`}
          checked={group.countReposYouDontOwn ?? false}
          disabled={group.sources.length === 0}
          onChange={(on) => editing.onEdit(countEdits(index, on))}
        />
      </div>
    </>
  );
}

/** A note at the panel's top: what waits, and why. */
function Notice({
  title,
  kind,
  children,
}: {
  readonly title: string;
  readonly kind: "waits";
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-chart-2 p-4" data-kind={kind}>
      <p className="type-label">{title}</p>
      <div className="flex flex-col gap-3 type-caption text-muted">{children}</div>
    </div>
  );
}

/** A group's label as typed: it keeps what's typed while the draft refuses it, and takes the draft's again on Undo. */
function LabelField({
  index,
  label,
  describedBy,
  onRename,
}: {
  readonly index: number;
  readonly label: string;
  readonly describedBy: string | undefined;
  readonly onRename: (to: string) => void;
}) {
  const [typed, setTyped] = useState(label);
  const [from, setFrom] = useState(label);
  if (label !== from) {
    setFrom(label);
    setTyped(label);
  }
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-2">
      <span className={LABEL}>Label</span>
      <input
        aria-describedby={describedBy}
        data-group={index}
        value={typed}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setTyped(next);
          setFrom(next);
          onRename(next);
        }}
        className={`${FIELD} w-full flex-none`}
      />
    </label>
  );
}

/** Remove group, which asks first and says how many extra cards go with it. */
function RemoveGroup({
  group,
  cards,
  onRemove,
}: {
  readonly group: ShownGroup;
  readonly cards: number;
  readonly onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  if (!asking)
    return (
      <button
        ref={opener}
        type="button"
        onClick={() => {
          setAsking(true);
          // Focus moves into the question once it's drawn.
          queueMicrotask(() => keep.current?.focus());
        }}
        className={LINK}
      >
        Remove group
      </button>
    );
  return (
    <div
      role="alertdialog"
      aria-label={`Remove ${group.label}?`}
      className="flex w-full flex-col gap-3 rounded-lg border border-chart-3 p-4"
    >
      <p className="type-label">Remove {group.label}?</p>
      <p className="type-caption text-muted">
        Its row leaves the data file
        {cards === 0
          ? "."
          : cards === 1
            ? ", and 1 extra card that counts it is removed too."
            : `, and ${cards} extra cards that count it are removed too.`}
      </p>
      <div className="flex gap-3">
        <button type="button" onClick={onRemove} className={BUTTON}>
          Remove
        </button>
        <button
          ref={keep}
          type="button"
          onClick={() => {
            setAsking(false);
            // Back to Remove group, which is drawn again in the question's place.
            queueMicrotask(() => opener.current?.focus());
          }}
          className={BUTTON}
        >
          Keep
        </button>
      </div>
    </div>
  );
}
