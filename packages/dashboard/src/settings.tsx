// Settings: tallied.yml as a form, one section at a time. Signed out, it's read-only: it shows what the site publishes
// (tallied.json), and nothing a visitor brings can change it; where the run published a sign-in Worker, Sign in goes
// to it. Signed in (sign-in.ts), it reads the owner's real tallied.yml from GitHub (settings-remote.ts) into a draft
// that every edit checks with the run's own reader (settings-draft.ts). Discard reads the file again. Review and save
// shows what changed (settings-diff.ts), and Save as pull request puts it on a new branch with a PR the owner merges on
// GitHub (settings-save.ts). The draft is app.tsx's, so it stays while the reader visits the other pages. app.tsx loads this file
// only when Settings opens, so tallied.yml's reader stays out of the other pages' scripts.
import type { DataFile, Issue } from "@tallied/core";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import { type DiffLine, diffParts, lineDiff } from "./settings-diff.ts";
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
import { remoteConfig } from "./settings-remote.ts";
import { saveAsPullRequest } from "./settings-save.ts";
import { Advanced, NOT_PUBLISHED, type OnEdit, Schedule, Sources } from "./settings-sections.tsx";
import { type Session, startSignIn, thisBrowser } from "./sign-in.ts";
import { here, siteOf } from "./site.ts";

/** Who's signed in, and where Sign in goes: app.tsx keeps both. */
export interface SignIn {
  /** The sign-in Worker, when the run published one; with none, there's no Sign in. */
  readonly worker: URL | undefined;
  readonly session: Session | undefined;
  /** Whether `session` is still the sign-in, when an answer asked for under it comes back. */
  readonly isCurrent: (session: Session) => boolean;
  readonly onSignOut: () => void;
}

/** Names this file's chunk for the dashboard's build (scripts/bundle.ts), which gives it a fixed name. */
export const CHUNK = "tallied:settings";

/** The sections, in the order the page lists them. */
const SECTIONS = ["sources", "schedule", "advanced"] as const;
type Section = (typeof SECTIONS)[number];

/** Whether focus is nowhere: on the page itself, as when the control that had it was taken away. */
const focusLost = () => document.activeElement === null || document.activeElement === document.body;

/** Saving the draft: not started, showing what changed, saving, saved as a PR (for that text), or what went wrong. */
type Saving =
  | "idle"
  | "review"
  | "saving"
  | { readonly url: string; readonly text: string }
  | { readonly problem: string };

/** Reading tallied.yml from GitHub: not asked, asked, or what went wrong. */
type Reading = "idle" | "reading" | { readonly problem: string; readonly issues: readonly Issue[] };

const REFUSED = "Your tallied.yml has problems the run would refuse, so Settings can't open it:";

const STORAGE_BLOCKED =
  "This browser blocks the storage signing in needs for this site, so Settings can't sign in here. Allow site data for it, then sign in again.";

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
  signIn,
  focusHeading,
}: {
  readonly file: DataFile;
  readonly signIn: SignIn;
  /** The signed-in owner's draft, kept by app.tsx across pages, or undefined while Settings shows what's published. */
  readonly draft: Draft | undefined;
  readonly onDraft: (update: (now: Draft | undefined) => Draft | undefined) => void;
  /** Whether to move focus to the heading when Settings opens, as it does when the reader comes from another page. */
  readonly focusHeading: boolean;
}) {
  const [section, setSection] = useState<Section>("sources");
  const heading = useRef<HTMLHeadingElement>(null);
  const toHeading = () => heading.current?.focus();
  // Reading tallied.yml from GitHub once signed in: what went wrong, if anything (with where the file is wrong, when
  // the run would refuse it), so the page says so and doesn't ask again until the reader does.
  const [reading, setReading] = useState<Reading>("idle");
  const { session, isCurrent, onSignOut } = signIn;
  useEffect(() => {
    if (session === undefined || draft !== undefined || reading !== "idle") return;
    setReading("reading");
    void remoteConfig(siteOf(here()), session.token)
      .then((remote) => {
        // Asked for under a sign-in that has since ended: dropped, whatever it says.
        if (!isCurrent(session)) return;
        if (!remote.ok) {
          if (remote.signedOut) onSignOut();
          setReading({ problem: remote.problem, issues: [] });
          return;
        }
        const opened = openDraft(remote.text);
        if (!opened.ok) {
          setReading({ problem: REFUSED, issues: opened.issues });
          return;
        }
        setReading("idle");
        // Never over a draft already open, as a second read (Settings closed and opened again) might find.
        onDraft((now) => now ?? opened.draft);
      })
      // remoteConfig turns every failure into a problem; this is a last guard so the page never stays on reading.
      .catch((error: unknown) => {
        console.error(error);
        if (isCurrent(session)) setReading({ problem: "tallied.yml couldn't be opened. Try again.", issues: [] });
      });
  }, [session, draft, reading, onDraft, onSignOut, isCurrent]);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);
  // A button that takes itself away (Discard, Sign out, Try again) would leave focus at the page's start, so focus goes
  // to the heading, from where the status line and the next control follow. A draft that opens when GitHub answers
  // takes nothing away, so it moves focus only if it was lost.
  // The same when GitHub's answer ends the sign-in, taking Sign out away: checked once the page has changed, and
  // without scrolling, as the reader may have scrolled down the sections while it was read.
  const hadDraft = useRef(draft !== undefined);
  const hadSession = useRef(session !== undefined);
  useEffect(() => {
    const opened = hadDraft.current !== (draft !== undefined);
    const ended = hadSession.current && session === undefined;
    if ((opened || ended) && focusLost()) heading.current?.focus({ preventScroll: true });
    hadDraft.current = draft !== undefined;
    hadSession.current = session !== undefined;
  }, [draft, session]);
  // A sign-in that couldn't start: only where the browser won't keep the nonce (sign-in.ts).
  const [signInBlocked, setSignInBlocked] = useState(false);
  const goSignIn = (worker: URL) => {
    const to = startSignIn(thisBrowser().storage, worker);
    if (to === undefined) setSignInBlocked(true);
    else window.location.assign(to);
  };
  const worker = signIn.worker;
  const signOut = () => {
    onSignOut();
    setReading("idle");
    toHeading();
  };
  const [saving, setSaving] = useState<Saving>("idle");
  // A draft dropped (Discard, Sign out) drops the save with it.
  useEffect(() => {
    if (draft === undefined) setSaving("idle");
  }, [draft]);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (saving === "review") reviewHeading.current?.focus();
  }, [saving]);
  const saved = typeof saving === "object" && "url" in saving ? saving : undefined;
  const canSave =
    draft !== undefined &&
    session !== undefined &&
    draft.issues.length === 0 &&
    changed(draft) &&
    saved?.text !== draft.text;
  const save = (from: Draft, signedIn: Session) => {
    setSaving("saving");
    void saveAsPullRequest({
      site: siteOf(here()),
      token: signedIn.token,
      original: from.original,
      text: from.text,
      now: new Date(),
    })
      .then((result) => {
        if (!isCurrent(signedIn)) return;
        if (result.ok) {
          setSaving({ url: result.url, text: from.text });
          return;
        }
        if (result.signedOut) onSignOut();
        setSaving({ problem: result.problem });
      })
      .catch((error: unknown) => {
        console.error(error);
        setSaving({ problem: "Saving didn't work. Try again." });
      });
  };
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
          <DraftStatus draft={draft} signedIn={session !== undefined} reading={reading === "reading"} />
        </div>
        <div className="flex flex-wrap gap-3">
          {canSave && saving !== "review" && saving !== "saving" ? (
            <button key="review" type="button" className={BUTTON} onClick={() => setSaving("review")}>
              Review and save
            </button>
          ) : null}
          {draft === undefined ? null : (
            // Discard reads tallied.yml from GitHub again.
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                onDraft(() => undefined);
                toHeading();
              }}
            >
              Discard
            </button>
          )}
          {session !== undefined ? (
            // Keyed apart from Sign in, so React never turns one into the other in place: focus on Sign out goes
            // with it when the sign-in ends, rather than landing on Sign in unannounced.
            <button key="sign-out" type="button" className={BUTTON} onClick={signOut}>
              Sign out
            </button>
          ) : worker === undefined ? null : (
            // A button, not a link: it first keeps the sign-in's one-time code in this tab (sign-in.ts), which a link
            // opened in another tab or copied elsewhere wouldn't have.
            <button key="sign-in" type="button" className={BUTTON} onClick={() => goSignIn(worker)}>
              Sign in to edit
            </button>
          )}
        </div>
      </div>
      {signInBlocked && session === undefined ? <Issues lead={STORAGE_BLOCKED} issues={[]} /> : null}
      {typeof reading === "object" ? (
        <Issues lead={reading.problem} issues={reading.issues}>
          {session === undefined ? null : (
            <button
              type="button"
              className={`${BUTTON} self-start`}
              onClick={() => {
                setReading("idle");
                toHeading();
              }}
            >
              Try again
            </button>
          )}
        </Issues>
      ) : null}
      {draft !== undefined && draft.issues.length > 0 ? (
        <Issues
          lead="The draft has problems the run would refuse; the sections show its last valid settings."
          issues={draft.issues}
        />
      ) : null}
      {saved === undefined ? null : (
        <div role="status" className="flex max-w-problem flex-col gap-2 rounded-lg border border-border bg-card p-5">
          <p className="type-label">Saved as a pull request. The run uses it once you merge it on GitHub.</p>
          <a href={saved.url} className="type-label text-accent underline">
            Open the pull request
          </a>
        </div>
      )}
      {typeof saving === "object" && "problem" in saving ? <Issues lead={saving.problem} issues={[]} /> : null}
      {(saving === "review" || saving === "saving") && draft !== undefined && session !== undefined ? (
        <section aria-labelledby="settings-review" className="flex min-w-0 flex-col gap-5">
          <h2 id="settings-review" ref={reviewHeading} tabIndex={-1} className="type-title">
            Changes to tallied.yml
          </h2>
          <Diff lines={lineDiff(draft.original, draft.text)} />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={BUTTON}
              disabled={saving === "saving"}
              onClick={() => save(draft, session)}
            >
              {saving === "saving" ? "Saving…" : "Save as pull request"}
            </button>
            <button
              type="button"
              className={BUTTON}
              disabled={saving === "saving"}
              onClick={() => {
                setSaving("idle");
                toHeading();
              }}
            >
              Back to editing
            </button>
          </div>
        </section>
      ) : (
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
      )}
    </>
  );
}

/** The line under the heading: what the page shows, and whether the draft has changed. */
function DraftStatus({
  draft,
  signedIn,
  reading,
}: {
  readonly draft: Draft | undefined;
  readonly signedIn: boolean;
  readonly reading: boolean;
}) {
  const dirty = useMemo(() => draft !== undefined && changed(draft), [draft]);
  const text =
    draft === undefined
      ? reading
        ? "Signed in · reading tallied.yml from GitHub"
        : signedIn
          ? "Signed in · tallied.yml isn't open"
          : "Published settings · read-only"
      : draft.issues.length > 0
        ? `Draft · ${draft.issues.length === 1 ? "1 problem" : `${draft.issues.length} problems`}`
        : `Draft · ${dirty ? "Changed" : "No changes"} · checked as the run checks it, as you type`;
  return (
    <p role="status" className="type-label-mono text-muted">
      {text}
    </p>
  );
}

/** tallied.yml's changes: removed and added lines, marked by sign and by name, not by colour alone. */
function Diff({ lines }: { readonly lines: readonly DiffLine[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card p-5">
      <ol className="flex min-w-max flex-col type-label-mono">
        {diffParts(lines).map((part, index) =>
          "folded" in part ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt whole from the same text each time.
            <li key={index} className="py-2 text-muted">
              {part.folded === 1 ? "1 unchanged line" : `${part.folded} unchanged lines`}
            </li>
          ) : (
            part.lines.map((line) => (
              <li
                key={`${line.kind} ${line.line}`}
                className={`flex gap-3 whitespace-pre ${line.kind === "same" ? "text-muted" : "text-text"}`}
              >
                <span aria-hidden="true" className="w-4 shrink-0">
                  {line.kind === "added" ? "+" : line.kind === "removed" ? "−" : ""}
                </span>
                <span className="sr-only">
                  {line.kind === "added" ? "Added: " : line.kind === "removed" ? "Removed: " : ""}
                </span>
                <span className={line.kind === "removed" ? "line-through" : ""}>
                  {line.text === "" ? " " : line.text}
                </span>
              </li>
            ))
          ),
        )}
      </ol>
    </div>
  );
}

/** A problem the page shows: what's wrong, where in tallied.yml when it's the file, and what to do (`children`). */
function Issues({
  lead,
  issues,
  children,
}: {
  readonly lead: ReactNode;
  readonly issues: readonly Issue[];
  readonly children?: ReactNode;
}) {
  return (
    <div role="alert" className="flex max-w-problem flex-col gap-2 rounded-lg border border-border bg-card p-5">
      <p className="type-label">{lead}</p>
      {issues.length === 0 ? null : (
        <ul className="flex flex-col gap-1 type-label-mono text-muted">
          {issues.map((issue) => (
            <li key={`${issue.path} ${issue.message}`}>
              {placeOf(issue.path)}: {messageOf(issue.message)}
            </li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}
