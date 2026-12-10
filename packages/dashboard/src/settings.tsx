// Settings: tallied.yml as a form, one section at a time. Signed out, it's read-only: it shows what the site publishes
// (tallied.json), and nothing a visitor brings can change it. Signing in, planned next, reads the owner's real
// tallied.yml from GitHub into a draft that every edit checks with the run's own reader (settings-draft.ts), and the
// draft's controls here (Discard, its problems, the sections' edits) are for that. The draft is app.tsx's, so it stays
// while the reader visits the other pages. app.tsx loads this file only when Settings opens, so tallied.yml's reader
// stays out of the other pages' scripts.
import type { DataFile, Issue } from "@tallied/core";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import {
  changed,
  type Draft,
  draftShown,
  editDraft,
  messageOf,
  placeOf,
  publishedShown,
  type Shown,
} from "./settings-draft.ts";
import { Advanced, NOT_PUBLISHED, type OnEdit, Schedule, Sources } from "./settings-sections.tsx";

/** Names this file's chunk for the dashboard's build (scripts/bundle.ts), which gives it a fixed name. */
export const CHUNK = "tallied:settings";

/** The sections, in the order the page lists them. */
const SECTIONS = ["sources", "schedule", "advanced"] as const;
type Section = (typeof SECTIONS)[number];

const TITLES: Readonly<Record<Section, string>> = { sources: "Sources", schedule: "Schedule", advanced: "Advanced" };

/** A section's line under its name in the list: what it holds now. */
function summary(section: Section, shown: Shown): string {
  switch (section) {
    case "sources":
      return shown.sources.length === 1 ? "1 source" : `${shown.sources.length} sources`;
    case "schedule":
      return shown.timezone ?? "UTC";
    case "advanced":
      return shown.exclude === undefined
        ? NOT_PUBLISHED
        : shown.exclude.length === 1
          ? "1 excluded path"
          : `${shown.exclude.length} excluded paths`;
  }
}

/** A button on the page's glass, as the header's menus are: a pill with its label. */
const BUTTON = `${TOUCH} glass cursor-pointer justify-center rounded-full px-5 type-label text-text wide:h-tab`;

export default function Settings({
  file,
  draft,
  onDraft,
  focusHeading,
}: {
  readonly file: DataFile;
  /** The signed-in owner's draft, kept by app.tsx across pages, or undefined while Settings shows what's published. */
  readonly draft: Draft | undefined;
  readonly onDraft: (update: (now: Draft | undefined) => Draft | undefined) => void;
  /** Whether to move focus to the heading when Settings opens, as it does when the reader comes from another page. */
  readonly focusHeading: boolean;
}) {
  const [section, setSection] = useState<Section>("sources");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);
  // Discarding a draft takes away the button that did it, as opening one will take away the sign-in button, so focus
  // goes to the heading, from where the status line and the next control follow, rather than to the page's start.
  const hadDraft = useRef(draft !== undefined);
  useEffect(() => {
    if (hadDraft.current !== (draft !== undefined)) heading.current?.focus();
    hadDraft.current = draft !== undefined;
  }, [draft]);
  const shown = useMemo(() => (draft === undefined ? publishedShown(file) : draftShown(draft)), [draft, file]);
  const edit: OnEdit = (edits) => onDraft((now) => (now === undefined ? now : editDraft(now, edits)));
  const titleId = "settings-section";
  return (
    <>
      <div className="flex flex-col gap-5 wide:flex-row wide:items-end wide:justify-between">
        <div className="flex flex-col gap-3">
          <h1 ref={heading} tabIndex={-1} className="type-heading">
            Settings
          </h1>
          <DraftStatus draft={draft} />
        </div>
        {draft === undefined ? null : (
          <button type="button" className={BUTTON} onClick={() => onDraft(() => undefined)}>
            Discard
          </button>
        )}
      </div>
      {draft !== undefined && draft.issues.length > 0 ? (
        <Issues
          lead="The draft has problems the run would refuse; the sections show its last valid settings."
          issues={draft.issues}
        />
      ) : null}
      <div className="grid gap-6 wide:grid-cols-[auto_minmax(0,1fr)] wide:gap-8">
        <nav
          aria-label="Settings sections"
          // On a phone the sections are a strip that scrolls sideways.
          data-scrolls-sideways
          className="flex gap-5 overflow-x-auto border-b border-border wide:w-menu wide:flex-col wide:gap-1 wide:border-b-0"
        >
          {SECTIONS.map((name) => (
            <button
              key={name}
              type="button"
              aria-current={section === name ? "true" : undefined}
              onClick={() => setSection(name)}
              className={`${TOUCH} shrink-0 cursor-pointer flex-col items-start gap-1 border-b-2 border-transparent py-3 text-left aria-[current=true]:border-accent wide:border-b-0 wide:border-l-2 wide:pl-5`}
            >
              <span className={`type-title ${section === name ? "text-text" : "text-muted"}`}>{TITLES[name]}</span>
              <span className="hidden type-label-mono text-muted wide:inline">{summary(name, shown)}</span>
            </button>
          ))}
        </nav>
        <section aria-labelledby={titleId} className="flex min-w-0 flex-col">
          <h2 id={titleId} className="sr-only">
            {TITLES[section]}
          </h2>
          {section === "sources" ? (
            <Sources shown={shown} onEdit={edit} />
          ) : section === "schedule" ? (
            <Schedule shown={shown} onEdit={edit} />
          ) : (
            <Advanced shown={shown} onEdit={edit} />
          )}
        </section>
      </div>
    </>
  );
}

/** The line under the heading: what the page shows, and whether the draft has changed. */
function DraftStatus({ draft }: { readonly draft: Draft | undefined }) {
  const dirty = useMemo(() => draft !== undefined && changed(draft), [draft]);
  const text =
    draft === undefined
      ? "Published settings · read-only"
      : draft.issues.length > 0
        ? `Draft · ${draft.issues.length === 1 ? "1 problem" : `${draft.issues.length} problems`}`
        : `Draft · ${dirty ? "Changed" : "No changes"} · checked as the run checks it, as you type`;
  return (
    <p role="status" className="type-label-mono text-muted">
      {text}
    </p>
  );
}

function Issues({ lead, issues }: { readonly lead: ReactNode; readonly issues: readonly Issue[] }) {
  return (
    <div role="alert" className="flex max-w-problem flex-col gap-2 rounded-lg border border-border bg-card p-5">
      <p className="type-label">{lead}</p>
      <ul className="flex flex-col gap-1 type-label-mono text-muted">
        {issues.map((issue) => (
          <li key={`${issue.path} ${issue.message}`}>
            {placeOf(issue.path)}: {messageOf(issue.message)}
          </li>
        ))}
      </ul>
    </div>
  );
}
