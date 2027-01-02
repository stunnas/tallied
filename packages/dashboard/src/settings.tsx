// Settings: tallied.yml as a form, one section at a time. Signed out, it's read-only: it shows what the site publishes
// (tallied.json), and nothing a visitor brings can change it; where the run published a sign-in Worker, Sign in goes
// to it. Signed in (sign-in.ts), it reads the owner's real tallied.yml from GitHub (settings-remote.ts) into a draft
// that every edit checks with the run's own reader (settings-draft.ts). Discard reads the file again. Review and save
// shows what changed, in words (settings-summary.ts) and line by line (settings-diff.ts, drawn by settings-review.tsx), and Save as pull request puts it on a new branch with a PR the owner merges on
// GitHub (settings-save.ts). Each change gets a mark (settings-marks.ts) on its control, in the review and in the PR's
// text, and the last section, What strangers see (settings-strangers.ts), shows what each output publishes now and after
// the draft is saved. The draft is app.tsx's, so it stays while the reader visits the other pages, and kept in
// the tab's session storage (settings-store.ts), from which a reload opens it again; Undo steps back one edit at a time. app.tsx loads this file
// only when Settings opens, or when the Overview opens while someone is signed in, for its Approve and run
// (approval.tsx), which rides in this file's chunk with tallied.yml's reader; so the reader stays out of the other
// pages' scripts until then.
import { type DataFile, type Issue, numberReuseIssues } from "@tallied/core";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { BUTTON, PRIMARY_BUTTON, TOUCH } from "./classes.ts";
import { focusLost } from "./focus.ts";
import { accountOf, repoOf } from "./github-api.ts";
import { cardsSummary } from "./settings-cards.ts";
import { Cards } from "./settings-cards-view.tsx";
import { lineDiff } from "./settings-diff.ts";
import type { KeptDraft } from "./settings-draft.ts";
import {
  changed,
  type Draft,
  draftShown,
  editDraft,
  messageOf,
  openDraft,
  openedShown,
  placeOf,
  publishedShown,
  reopenDraft,
  type Shown,
  undoDraft,
} from "./settings-draft.ts";
import { Groups, type GroupsEditing } from "./settings-groups-view.tsx";
import { countWords, hourText, plural, SHOW_LEVELS } from "./settings-labels.ts";
import { namedCount, yearLanguages } from "./settings-languages.ts";
import { Languages } from "./settings-languages-view.tsx";
import { marksOf, newMarksText } from "./settings-marks.ts";
import {
  addNamedEdits,
  addOwnerEdits,
  addOwnerProblem,
  namedProblem,
  namesOf,
  ownerProblem,
  removeNamedEdits,
  removeOwnerEdits,
  reviewTimesEdits,
} from "./settings-names.ts";
import { NamesAndReviews, type NamesEditing } from "./settings-names-view.tsx";
import { remoteConfig } from "./settings-remote.ts";
import { Review } from "./settings-review.tsx";
import { addEdits, dayFigures, figuresOf, idProblem, removeEdits, restoreEdits, rowsOf } from "./settings-rows.ts";
import type { RowsEditing } from "./settings-rows-view.tsx";
import { saveAsPullRequest } from "./settings-save.ts";
import {
  Advanced,
  type Marking,
  NOT_PUBLISHED,
  type OnEdit,
  Privacy,
  Schedule,
  Sources,
} from "./settings-sections.tsx";
import { strangers } from "./settings-strangers.ts";
import { Strangers } from "./settings-strangers-view.tsx";
import { changesBetween } from "./settings-summary.ts";
import { type Session, startSignIn, thisBrowser } from "./sign-in.ts";
import { here, siteOf } from "./site.ts";
import type { LookLoaded } from "./studio-look.ts";

/** Who's signed in, and where Sign in goes: app.tsx keeps both. */
export interface SignIn {
  /** The sign-in Worker, when the run published one; with none, there's no Sign in. */
  readonly worker: URL | undefined;
  readonly session: Session | undefined;
  /** Whether `session` is still the sign-in, when an answer asked for under it comes back. */
  readonly isCurrent: (session: Session) => boolean;
  readonly onSignOut: () => void;
}

/** The Overview's Approve and run, in this chunk since it needs tallied.yml's reader too. */
export { default as Approval } from "./approval.tsx";
/** Help's read of tallied.yml for the signed-in owner, in this chunk since it needs tallied.yml's reader too. */
export { readLive } from "./help-live.ts";

/** Names this file's chunk for the dashboard's build (scripts/bundle.ts), which gives it a fixed name. */
export const CHUNK = "tallied:settings";

/** The sections, in the order the page lists them. */
const SECTIONS = [
  "sources",
  "privacy",
  "names",
  "groups",
  "languages",
  "cards",
  "schedule",
  "advanced",
  "strangers",
] as const;
type Section = (typeof SECTIONS)[number];

/**
 * Saving the draft: not started, showing what changed, saving, just saved (the PR itself is kept on the draft, which
 * outlasts this page), or what went wrong.
 */
export type Saving = "idle" | "review" | "saving" | "saved" | { readonly problem: string };

/** Reading tallied.yml from GitHub: not asked, asked, or what went wrong. */
type Reading = "idle" | "reading" | { readonly problem: string; readonly issues: readonly Issue[] };

const REFUSED = "Your tallied.yml has problems the run would refuse, so Settings can't open it:";

const STORAGE_BLOCKED =
  "This browser blocks the storage signing in needs for this site, so Settings can't sign in here. Allow site data for it, then sign in again.";

const TITLES: Readonly<Record<Section, string>> = {
  sources: "Sources",
  privacy: "Privacy",
  names: "Names and reviews",
  groups: "Groups",
  languages: "Languages",
  cards: "Cards",
  schedule: "Schedule",
  advanced: "Advanced",
  strangers: "What strangers see",
};

/**
 * A part of Settings that scrolls on its own where Settings fits the window (settings-fit): padded inside and pulled
 * out by the same amount, so a focus ring at its edge isn't clipped, with room on the right for the scrollbar.
 */
const SCROLLS =
  "settings-fit:min-h-0 settings-fit:overflow-y-auto settings-fit:-m-2 settings-fit:p-2 settings-fit:pr-4";

/** The problems and the saved message: a third of the height at most where Settings fits the window. */
const NOTICES = `flex flex-col gap-5 empty:hidden settings-fit:max-h-1/3 settings-fit:shrink-0 ${SCROLLS}`;

/**
 * What an Undo stepped back, in words: each setting it changed back, or that the draft went back a step, then how many
 * steps are left, which also makes each Undo's message differ from the last, so a screen reader reads every one.
 */
function undoneText(before: Shown, after: Shown, left: number): string {
  const back = changesBetween(before, after).map((change) => change.name);
  const what = back.length === 0 ? "Undid the last edit." : `Undid: ${back.join(", ")}.`;
  return `${what} ${left === 0 ? "Nothing more to undo." : left === 1 ? "1 more to undo." : `${left} more to undo.`}`;
}

/** A section's line under its name in the list: what it holds now, and for What strangers see, how many changes it marks. */
function summary(
  section: Section,
  shown: Shown,
  marked: number,
  lookRead: boolean,
  /** How many groups the last publish lists, for the line signed out. */
  groupsPublished: number,
): string {
  switch (section) {
    case "privacy":
      return shown.anonymousShow === undefined
        ? countWords(shown.showCount)
        : `${countWords(shown.showCount)} · rows: ${SHOW_LEVELS[shown.anonymousShow]}`;
    case "names":
      return [
        plural(shown.namedOwners.length, "owner"),
        ...(shown.namedRepos === undefined ? [] : [plural(shown.namedRepos.length, "repo")]),
        `review times: ${shown.firstReviewTimes ? "On" : "Off"}`,
      ].join(" · ");
    case "groups": {
      const count = shown.groups === undefined ? groupsPublished : shown.groups.groups.length;
      return count === 0 ? "All only" : plural(count, "group");
    }
    case "languages": {
      const languages = shown.languages;
      if (languages === undefined) return lookRead ? NOT_PUBLISHED : "Reading cards/look.json";
      const hidden = new Set(languages.hide).size;
      return [`up to ${namedCount(languages.top)} named`, ...(hidden === 0 ? [] : [`${hidden} hidden`])].join(" · ");
    }
    case "cards":
      return shown.cards === undefined
        ? lookRead
          ? NOT_PUBLISHED
          : "Reading cards/look.json"
        : cardsSummary(shown.cards);
    case "strangers":
      return !shown.editable ? "Read-only" : marked === 1 ? "1 change" : `${marked} changes`;
    case "sources":
      return shown.sources.length === 1 ? "1 source" : `${shown.sources.length} sources`;
    case "schedule": {
      const zone = shown.timezone ?? "UTC";
      return shown.scheduleHour === undefined ? zone : `${zone} · from ${hourText(shown.scheduleHour)}`;
    }
    case "advanced":
      return shown.exclude === undefined
        ? NOT_PUBLISHED
        : shown.exclude.length === 1
          ? "1 excluded path"
          : `${shown.exclude.length} excluded paths`;
  }
}

export default function Settings({
  file,
  look,
  draft,
  kept,
  onDraft,
  saving,
  onSaving: setSaving,
  signIn,
  focusHeading,
}: {
  readonly file: DataFile;
  /** cards/look.json, which signed out says what the cards name; undefined while it's still being read. */
  readonly look: LookLoaded | undefined;
  readonly signIn: SignIn;
  /**
   * Saving the draft, kept by app.tsx with the draft, so a save that's under way, or how it ended, lasts while the
   * reader visits other pages: Save isn't offered twice, and a problem that comes back meanwhile is still shown.
   */
  readonly saving: Saving;
  readonly onSaving: (saving: Saving) => void;
  /** The signed-in owner's draft, kept by app.tsx across pages, or undefined while Settings shows what's published. */
  readonly draft: Draft | undefined;
  readonly onDraft: (update: (now: Draft | undefined) => Draft | undefined) => void;
  /**
   * The draft kept before a reload, until a draft opens (app.tsx): Settings opens it again rather than reading GitHub's
   * file. Read, not taken, so an effect that runs twice sees it both times.
   */
  readonly kept: () => KeptDraft | undefined;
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
    // A draft kept before a reload opens again as it was, history and all; one the run's checks no longer take isn't
    // opened, and GitHub's file is read instead, whose draft then replaces it in storage. A reopened draft skips that
    // read, so a file changed on GitHub since, or a sign-in GitHub has ended, shows at Save, which checks both.
    const stored = kept();
    const reopened = stored === undefined ? undefined : reopenDraft(stored);
    if (reopened !== undefined) {
      onDraft((now) => now ?? reopened);
      return;
    }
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
  }, [session, draft, reading, onDraft, onSignOut, isCurrent, kept]);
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
    // app.tsx's sign out drops the save with the draft.
    toHeading();
  };
  // Saving moves focus on its own only to what replaced the control that had it: the review's heading when Review and
  // save opens it here (a review still open from before a page change keeps the page's own focus), and, if focus was
  // lost when the review closed, the saved message when the PR is open or the page's heading when saving fails. A
  // reader who moved on while it saved is left where they are.
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const savedBox = useRef<HTMLDivElement>(null);
  const openedReview = useRef(false);
  useEffect(() => {
    if (saving === "review" && openedReview.current) reviewHeading.current?.focus();
    openedReview.current = false;
    if (saving === "review") return;
    if (saving === "saved" && focusLost()) savedBox.current?.focus();
    else if (typeof saving === "object" && focusLost()) heading.current?.focus();
  }, [saving]);
  // The PR this draft's text was saved as; an edit since then is a new draft to save, and the message goes.
  const saved = draft?.saved !== undefined && draft.saved.text === draft.text ? draft.saved : undefined;
  // Whether the draft changes anything, worked out once per draft: it reads the file's text, so not on every render.
  const dirty = useMemo(() => draft !== undefined && changed(draft), [draft]);
  // The draft's problems: the run's reader's, and once it reads, the anonymous row numbers it reuses or drops against
  // the last publish, which the run refuses too (core's publish/numbers.ts). Settings' own controls never make those;
  // a file edited by hand can.
  const problems = useMemo(
    () =>
      draft === undefined
        ? []
        : draft.issues.length > 0
          ? draft.issues
          : numberReuseIssues(draft.config, file.settings),
    [draft, file],
  );
  const canSave = draft !== undefined && session !== undefined && problems.length === 0 && dirty && saved === undefined;
  const save = (from: Draft, signedIn: Session) => {
    if (saving === "saving") return;
    setSaving("saving");
    void saveAsPullRequest({
      site: siteOf(here()),
      token: signedIn.token,
      original: from.original,
      text: from.text,
      now: new Date(),
      marks: seen.marks,
    })
      .then((result) => {
        if (!isCurrent(signedIn)) return;
        if (result.ok) {
          // On the draft, app.tsx's, so a save that ends after Settings closed is still kept.
          // Saving ends the undo history: what's saved is where Undo starts again.
          onDraft((now) =>
            now === undefined ? now : { ...now, history: [], saved: { url: result.url, text: from.text } },
          );
          setSaving("saved");
          return;
        }
        if (result.signedOut) onSignOut();
        setSaving({ problem: result.problem });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (isCurrent(signedIn)) setSaving({ problem: "Saving didn't work. Try again." });
      });
  };
  // The changes to review, worked out once per draft rather than on every render of the review.
  const reviewing = saving === "review" || saving === "saving";
  // The review shows, with its buttons in the heading's row, only with a draft and a sign-in to save it under.
  const inReview = reviewing && draft !== undefined && session !== undefined;
  const original = draft?.original;
  const text = draft?.text;
  const lines = useMemo(
    () => (reviewing && original !== undefined && text !== undefined ? lineDiff(original, text) : undefined),
    [reviewing, original, text],
  );
  // The changes in words: the settings as opened against the draft's.
  const changes = useMemo(
    () => (reviewing && draft !== undefined ? changesBetween(openedShown(draft), draftShown(draft)) : []),
    [reviewing, draft],
  );
  const published = look?.ok === true ? look.look : undefined;
  const shown = useMemo(
    () => (draft === undefined ? publishedShown(file, published) : draftShown(draft)),
    [draft, file, published],
  );
  // The year's languages depend on the file alone, so they aren't worked out again on every edit.
  const year = useMemo(() => yearLanguages(file), [file]);
  // What strangers see, and the draft's marks (none signed out), for the section, the controls and Review and save.
  const seen = useMemo(() => strangers(file, draft), [file, draft]);
  // Open What strangers see from a Where it shows: the panel's button goes with it, so focus moves to the section.
  const openSection = useRef<HTMLElement>(null);
  const [toSection, setToSection] = useState(false);
  useEffect(() => {
    if (!toSection) return;
    setToSection(false);
    openSection.current?.focus();
  }, [toSection]);
  const marking: Marking = {
    marks: seen.marks,
    rows: seen.rows,
    onOpenStrangers: () => {
      setSection("strangers");
      setToSection(true);
    },
  };
  // What the status line says to a screen reader: what the last Undo stepped back (the undone setting may be in a
  // section that isn't open), or the marks the last edit newly gave; the next edit or Undo replaces it.
  const [spoken, setSpoken] = useState("");
  // A draft dropped (Discard, Sign out) or saved starts with nothing to say.
  const open = draft !== undefined;
  const savedUrl = draft?.saved?.url;
  useEffect(() => {
    if (!open || savedUrl !== undefined) setSpoken("");
  }, [open, savedUrl]);
  const edit: OnEdit = (edits) => {
    if (edits.length === 0) return;
    // The marks this edit newly gives are worked out here, from the draft before and after it, and said on the status
    // line, as a mark appears beside its control where a screen reader wouldn't otherwise come across it.
    // One edit per event, as every control makes: the draft here is the one the edit applies to.
    setSpoken(
      draft === undefined
        ? ""
        : newMarksText(marksOf(draft, file.settings), marksOf(editDraft(draft, edits), file.settings)),
    );
    onDraft((now) => (now === undefined ? now : editDraft(now, edits)));
  };
  // Privacy's anonymous rows: the draft's, with those it removed, or signed out, the published ones.
  const opened = useMemo(() => (draft === undefined ? undefined : openedShown(draft)), [draft]);
  // What the site published for each row depends on the file alone, so it isn't worked out again on every edit.
  const repoFigures = useMemo(() => dayFigures(file), [file]);
  const figures = useMemo(() => figuresOf(file, repoFigures), [file, repoFigures]);
  const siteOwner = siteOf(here()).owner;
  const rows = useMemo(() => rowsOf(shown, opened, file, figures), [shown, opened, file, figures]);
  const rowsEditing: RowsEditing | undefined =
    draft === undefined
      ? undefined
      : {
          onEdit: edit,
          onAdd: (typed) => {
            const problem = idProblem(typed, rows, draft.config.named.repos);
            if (problem === undefined) edit(addEdits(typed, rows, shown.anonymousRows.length));
            return problem;
          },
          onRemove: (row) => edit(removeEdits(row, rows, file)),
          onRestore: (row) => edit(restoreEdits(row, rows, shown.anonymousRows.length)),
          login: siteOwner,
        };
  const names = useMemo(() => namesOf(shown, opened, file, repoFigures), [shown, opened, file, repoFigures]);
  const token = session?.token;
  const checkOwner = useMemo(
    () => (login: string) =>
      token === undefined
        ? Promise.resolve({ state: "unknown" as const, problem: "You're signed out, so GitHub wasn't asked." })
        : accountOf(login, token),
    [token],
  );
  const checkRepo = useMemo(
    () => (name: string) =>
      token === undefined
        ? Promise.resolve({ state: "unknown" as const, problem: "You're signed out, so GitHub wasn't asked." })
        : repoOf(name, token),
    [token],
  );
  const groupsEditing: GroupsEditing | undefined =
    draft === undefined ? undefined : { onEdit: edit, checkRepo, login: siteOwner };
  const namesEditing: NamesEditing | undefined =
    draft === undefined
      ? undefined
      : {
          onEdit: edit,
          ownerProblem: (typed) => ownerProblem(typed, names, siteOwner),
          checkOwner,
          onAddOwner: (typed, account) => {
            const problem = addOwnerProblem(typed, names, siteOwner, account);
            if (problem === undefined) edit(addOwnerEdits(typed, shown.namedOwners.length));
            return problem;
          },
          onRemoveOwner: (owner) => owner.index !== undefined && edit(removeOwnerEdits(owner.index)),
          onAddNamed: (typed) => {
            const problem = namedProblem(typed, names, rows);
            if (problem === undefined) edit(addNamedEdits(typed, shown.namedRepos?.length ?? 0));
            return problem;
          },
          onRemoveNamed: (repo) => edit(removeNamedEdits(repo.index)),
          onReviewTimes: (on) => edit(reviewTimesEdits(on)),
          login: siteOwner,
        };
  const titleId = "settings-section";
  return (
    <>
      <div className="flex flex-col gap-5 wide:flex-row wide:items-end wide:justify-between">
        <div className="flex flex-col gap-3">
          <h1 ref={heading} tabIndex={-1} className="type-heading">
            Settings
          </h1>
          <DraftStatus
            draft={draft}
            dirty={dirty}
            problems={problems.length}
            signedIn={session !== undefined}
            reading={reading === "reading"}
            saving={saving === "saving"}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          {draft === undefined || draft.history.length === 0 || reviewing ? null : (
            // Steps back one edit. Once there's nothing left to undo it goes, so focus goes to the heading.
            <button
              key="undo"
              type="button"
              className={BUTTON}
              onClick={() => {
                const last = draft.history.length === 1;
                const back = undoDraft(draft);
                onDraft((now) => (now === undefined ? now : undoDraft(now)));
                setSpoken(undoneText(draftShown(draft), draftShown(back), back.history.length));
                if (last) toHeading();
              }}
            >
              Undo
            </button>
          )}
          {inReview ? (
            // Back to the sections, in the heading's row with Save, so where Settings fits the window both stay in view
            // however long the review is.
            <button
              key="back"
              type="button"
              className={BUTTON}
              aria-disabled={saving === "saving"}
              onClick={() => {
                if (saving === "saving") return;
                setSaving("idle");
                toHeading();
              }}
            >
              Back to editing
            </button>
          ) : null}
          {draft === undefined || !dirty ? null : (
            // Discard reads tallied.yml from GitHub again, so it shows only once there's something to discard (a change
            // to the settings, or a problem); not while saving, which would drop the PR it opens.
            <button
              type="button"
              className={BUTTON}
              aria-disabled={saving === "saving"}
              onClick={() => {
                if (saving === "saving") return;
                onDraft(() => undefined);
                setSaving("idle");
                toHeading();
              }}
            >
              Discard
            </button>
          )}
          {canSave && saving !== "review" && saving !== "saving" ? (
            <button
              key="review"
              type="button"
              className={PRIMARY_BUTTON}
              onClick={() => {
                openedReview.current = true;
                setSaving("review");
              }}
            >
              Review and save
            </button>
          ) : null}
          {inReview && draft !== undefined && session !== undefined ? (
            // aria-disabled rather than disabled while saving, so focus stays here; the status line says it's saving.
            <button
              key="save"
              type="button"
              className={PRIMARY_BUTTON}
              aria-disabled={saving === "saving"}
              onClick={() => save(draft, session)}
            >
              {saving === "saving" ? "Saving…" : "Save as pull request"}
            </button>
          ) : null}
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
      {draft === undefined ? null : (
        <p role="status" className="sr-only">
          {spoken}
        </p>
      )}
      {/* Problems and the saved message. Where Settings fits the window, they take at most a third of its height and
          scroll on their own, so the open section below always keeps room. Hidden while it holds nothing
          (empty:hidden), so a notice added below shows without a second list. */}
      <section
        aria-label="Problems and messages"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Tab always reaches it, so where it scrolls a keyboard can scroll a long list of problems, which may hold no control.
        tabIndex={0}
        className={NOTICES}
      >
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
        ) : problems.length > 0 ? (
          <Issues
            lead="The draft reuses or drops anonymous row numbers your deployed tallied.json shows or retires, which the run refuses: a number stays on its repo, or retired, for good. If that file isn't from a publish you made, your Pages site was changed: the README says what to do."
            issues={problems}
          />
        ) : null}
        {saved === undefined ? null : (
          <div
            ref={savedBox}
            tabIndex={-1}
            role="status"
            className="flex max-w-problem flex-col gap-3 rounded-lg border border-border bg-card p-5"
          >
            <p className="type-label">Saved as a pull request. The run uses it once you merge it on GitHub.</p>
            <a href={saved.url} className={`${BUTTON} self-start no-underline`}>
              Open the pull request
            </a>
          </div>
        )}
        {typeof saving === "object" && "problem" in saving ? <Issues lead={saving.problem} issues={[]} /> : null}
      </section>
      {inReview && draft !== undefined ? (
        // Where Settings fits the window (settings-fit), the review scrolls on its own below the heading's row.
        <section
          aria-labelledby="settings-review"
          className={`flex min-w-0 flex-col gap-5 settings-fit:flex-1 ${SCROLLS}`}
        >
          <h2 id="settings-review" ref={reviewHeading} tabIndex={-1} className="type-title">
            Changes to tallied.yml
          </h2>
          <Review lines={lines ?? []} changes={changes} marks={seen.marks} />
        </section>
      ) : (
        // Where Settings fits the window (settings-fit), the page doesn't scroll: the heading's row and the section list
        // stay, and only the open section scrolls, ending where its settings end.
        <div className="grid gap-6 wide:grid-cols-[auto_minmax(0,1fr)] wide:gap-8 settings-fit:min-h-0 settings-fit:flex-1 settings-fit:grid-rows-[minmax(0,1fr)]">
          <nav
            aria-label="Settings sections"
            // On a phone the sections are a strip that scrolls sideways.
            data-scrolls-sideways
            className="flex gap-5 overflow-x-auto border-b border-border wide:w-menu wide:flex-col wide:gap-1 wide:border-b-0"
          >
            {SECTIONS.map((name) => [
              // What strangers see is set apart below the sections, as the one that shows rather than sets, by a line
              // of its own, so the open section's accent bar never meets it.
              name === "strangers" ? (
                <span key="apart" aria-hidden="true" className="my-3 hidden border-t border-border wide:block" />
              ) : null,
              <button
                key={name}
                type="button"
                aria-current={section === name ? "true" : undefined}
                onClick={() => setSection(name)}
                className={`${TOUCH} shrink-0 cursor-pointer flex-col items-start gap-1 border-b-2 border-transparent py-3 text-left aria-[current=true]:border-accent wide:border-b-0 wide:border-l-2 wide:pl-5`}
              >
                <span className={`type-title ${section === name ? "text-text" : "text-muted"}`}>{TITLES[name]}</span>
                <span className="hidden type-label-mono text-muted wide:inline">
                  {summary(name, shown, seen.marks.length, look !== undefined, file.settings.groups.length)}
                </span>
              </button>,
            ])}
          </nav>
          <section
            ref={openSection}
            aria-labelledby={titleId}
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Tab always reaches it, so where it scrolls a keyboard can scroll it, signed out too, when its controls can't take focus; named by its heading.
            tabIndex={0}
            className={`flex min-w-0 flex-col ${SCROLLS}`}
          >
            <h2 id={titleId} className="sr-only">
              {TITLES[section]}
            </h2>
            {section === "sources" ? (
              <Sources shown={shown} onEdit={edit} marking={marking} />
            ) : section === "privacy" ? (
              <Privacy shown={shown} onEdit={edit} marking={marking} rows={rows} editing={rowsEditing} />
            ) : section === "names" ? (
              <NamesAndReviews shown={shown} names={names} marking={marking} editing={namesEditing} />
            ) : section === "groups" ? (
              <Groups
                file={file}
                draft={shown.groups}
                opened={opened?.groups}
                sources={shown.sources}
                scoped={draft?.config.cards.scoped ?? []}
                marking={marking}
                editing={groupsEditing}
                issues={draft?.issues ?? []}
              />
            ) : section === "languages" ? (
              <Languages
                shown={shown}
                file={file}
                year={year}
                opened={draft?.opened.languages}
                onEdit={edit}
                marking={marking}
                problem={look?.ok === false ? look.problem : undefined}
                issues={draft?.issues ?? []}
              />
            ) : section === "cards" ? (
              <Cards
                shown={shown}
                file={file}
                year={year}
                look={published}
                login={published?.login ?? siteOwner ?? file.settings.sources[0]?.label ?? ""}
                onEdit={edit}
                problem={look?.ok === false ? look.problem : undefined}
              />
            ) : section === "schedule" ? (
              <Schedule shown={shown} onEdit={edit} />
            ) : section === "advanced" ? (
              <Advanced shown={shown} onEdit={edit} marking={marking} />
            ) : (
              <Strangers file={file} rows={seen.rows} editing={draft !== undefined} owner={siteOf(here()).owner} />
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
  dirty,
  problems,
  signedIn,
  reading,
  saving,
}: {
  readonly draft: Draft | undefined;
  /** Whether the draft changes anything, which Settings works out once per draft. */
  readonly dirty: boolean;
  /** How many problems the draft has that the run would refuse. */
  readonly problems: number;
  readonly signedIn: boolean;
  readonly reading: boolean;
  /** Whether the draft is being saved: said here, in the status line, so a screen reader hears it. */
  readonly saving: boolean;
}) {
  const text =
    draft === undefined
      ? reading
        ? "Signed in · reading tallied.yml from GitHub"
        : signedIn
          ? "Signed in · tallied.yml isn't open"
          : "Published settings · read-only"
      : saving
        ? "Draft · saving as a pull request"
        : problems > 0
          ? `Draft · ${problems === 1 ? "1 problem" : `${problems} problems`}`
          : `Draft · ${dirty ? "Changed" : "No changes"} · checked as the run checks it, as you type`;
  return (
    <p role="status" className="type-label-mono text-muted">
      {text}
    </p>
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
