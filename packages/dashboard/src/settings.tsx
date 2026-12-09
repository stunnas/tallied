// Settings: tallied.yml as a form, one section at a time. Anyone can read what the site publishes here; the owner opens
// their tallied.yml (from a file or pasted) to make a draft, which every edit checks with the run's own reader
// (settings-draft.ts). Nothing is saved or sent from here: Copy YAML and saving come later, so for now Discard is the
// only way out of a draft. The draft itself is app.tsx's, so it stays while the reader visits the other pages.
// app.tsx loads this file only when Settings opens, so tallied.yml's reader stays out of the other pages' scripts.
import type { DataFile, Issue } from "@tallied/core";
import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import {
  changed,
  type Draft,
  draftShown,
  editDraft,
  messageOf,
  openDraft,
  placeOf,
  publishedShown,
  type Shown,
} from "./settings-draft.ts";
import { Advanced, Schedule, Sources } from "./settings-sections.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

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
        ? "Not published"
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
  /** The draft, kept by app.tsx across pages, or undefined while Settings shows what's published. */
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
  // Opening a draft or discarding one replaces the button that did it, so focus goes to the heading, from where the
  // status line and the next control follow, rather than to the page's start.
  const hadDraft = useRef(draft !== undefined);
  useEffect(() => {
    if (hadDraft.current !== (draft !== undefined)) heading.current?.focus();
    hadDraft.current = draft !== undefined;
  }, [draft]);
  const shown = useMemo(() => (draft === undefined ? publishedShown(file) : draftShown(draft)), [draft, file]);
  const edit = (edits: Parameters<typeof editDraft>[1]) =>
    onDraft((now) => (now === undefined ? now : editDraft(now, edits)));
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
        {draft === undefined ? (
          <OpenFile onOpen={(opened) => onDraft(() => opened)} />
        ) : (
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
      ? "Published settings · open your tallied.yml to change them"
      : draft.issues.length > 0
        ? `Draft · ${draft.issues.length === 1 ? "1 problem" : `${draft.issues.length} problems`}`
        : `Draft · ${dirty ? "Changed" : "No changes"} · checked as the run checks it, as you type`;
  return (
    <p role="status" className="type-label-mono text-muted">
      {text}
    </p>
  );
}

/**
 * Open the owner's tallied.yml, from a file or pasted, as a draft. A file the run would refuse says why instead: under
 * the buttons for a picked file, and inside the paste panel for a pasted one, so the panel doesn't cover it.
 */
function OpenFile({ onOpen }: { readonly onOpen: (draft: Draft) => void }) {
  const [refused, setRefused] = useState<{ readonly from: "file" | "paste"; readonly issues: readonly Issue[] }>();
  const [pasted, setPasted] = useState("");
  const [pasting, setPasting] = useState(false);
  const tryOpen = (text: string, from: "file" | "paste") => {
    const opened = openDraft(text);
    if (opened.ok) {
      setRefused(undefined);
      setPasting(false);
      onOpen(opened.draft);
    } else setRefused({ from, issues: opened.issues });
  };
  const lead = "That file doesn't pass the checks the run makes, so it can't open:";
  return (
    <div className="flex flex-col gap-3 wide:items-end">
      <div className="flex flex-wrap gap-3">
        <label className={`${BUTTON} has-focus-visible:outline-2 has-focus-visible:outline-accent`}>
          Open tallied.yml
          <input
            type="file"
            accept=".yml,.yaml"
            className="sr-only"
            onChange={(event) => {
              const picked = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (picked === undefined) return;
              // readConfig refuses a larger file anyway; this saves reading one into memory first.
              if (picked.size > MAX_CONFIG_BYTES) {
                setRefused({
                  from: "file",
                  issues: [{ path: "", message: `is larger than ${MAX_CONFIG_BYTES} bytes` }],
                });
                return;
              }
              void picked.text().then(
                (text) => tryOpen(text, "file"),
                () => setRefused({ from: "file", issues: [{ path: "", message: "couldn't be read" }] }),
              );
            }}
          />
        </label>
        <Popover open={pasting} onOpenChange={setPasting}>
          <PopoverTrigger className={BUTTON}>Paste tallied.yml</PopoverTrigger>
          <PopoverContent label="Paste tallied.yml" size="wide">
            <form
              className="flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                tryOpen(pasted, "paste");
              }}
            >
              <label htmlFor="settings-paste" className="type-label">
                Your tallied.yml
              </label>
              <textarea
                id="settings-paste"
                value={pasted}
                onChange={(event) => setPasted(event.currentTarget.value)}
                rows={12}
                spellCheck={false}
                className="w-full resize-y rounded-md border border-border bg-page p-3 type-label-mono text-text"
              />
              <p className="type-caption text-muted">It stays in this browser tab: nothing is saved or sent.</p>
              {refused?.from === "paste" ? <Issues lead={lead} issues={refused.issues} /> : null}
              <button
                type="submit"
                className={`${TOUCH} cursor-pointer justify-center rounded-full bg-action-fill px-5 type-label text-action-text wide:h-tab`}
              >
                Open the draft
              </button>
            </form>
          </PopoverContent>
        </Popover>
      </div>
      {refused?.from === "file" ? <Issues lead={lead} issues={refused.issues} /> : null}
    </div>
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
