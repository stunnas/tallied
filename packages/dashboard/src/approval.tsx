// The Overview's Approve and run, for the signed-in owner only (approve.ts holds the rules): it reads tallied.yml from
// GitHub, lists the changes waiting for approval against the deployed tallied.json, and starts the approving run. The
// copy follows the flow's own words: "Approve and run", then "Run started", then the run's own result. It renders only
// for a signed-in owner; its code rides in settings.js (settings.tsx says why), which a visitor fetches only by opening
// Settings. With nothing waiting and no run under way, it shows nothing.

import type { DataFile } from "@tallied/core";
import { type ReactNode, type Ref, useEffect, useMemo, useRef, useState } from "react";
import { runState, startApprovingRun, waitingChanges } from "./approve.ts";
import { BUTTON, TOUCH } from "./classes.ts";
import { focusLost } from "./focus.ts";
import { remoteConfig, UNREAD } from "./settings-remote.ts";
import type { Session } from "./sign-in.ts";
import { here, runsUrl, siteOf } from "./site.ts";

/**
 * Where a started run is: followed ("running"); started but not followed, since GitHub gave no ID, it couldn't be
 * asked about, or it ran too long to wait for ("unknown"); or ended.
 */
export type RunStatus = "running" | "unknown" | "succeeded" | "failed";

/** A run the page started. */
export interface StartedRun {
  readonly runId: number | undefined;
  readonly url: string | undefined;
  readonly status: RunStatus;
  /**
   * Once it succeeded: whether tallied.json was read again ("read"), couldn't be ("unread"), or isn't yet (undefined),
   * so the page says what it published only when it knows.
   */
  readonly reread?: "read" | "unread";
}

/**
 * Approve and run's state, kept by app.tsx so it outlasts a visit to another page: starting a run, the run it started,
 * or why it couldn't start.
 */
export type Approving = "idle" | "starting" | StartedRun | { readonly problem: string };

const isStarted = (approving: Approving): approving is StartedRun =>
  typeof approving === "object" && "status" in approving;

/** How often a run is asked about, and for how long, past the workflow's own 30-minute limit on reading. */
const POLL_MS = 10_000;
const POLL_FOR_MS = 45 * 60_000;

/** The panel's box, as Settings' saved box: a bordered card with one gap. */
const BOX = "flex max-w-problem flex-col gap-3 rounded-lg border border-border bg-card p-5";
const LINK = `${TOUCH} type-label underline underline-offset-(--spacing-2)`;

/** Moves focus to the Overview's heading, when the control that had it has gone. */
const focusOverview = () => document.querySelector<HTMLElement>("main h1")?.focus();

export default function Approval({
  file,
  session,
  isCurrent,
  onSignOut,
  approving,
  onApproving: setApproving,
  onReload,
}: {
  readonly file: DataFile;
  readonly session: Session;
  /** Whether a sign-in is still the page's, so an answer asked for under one that has ended is dropped. */
  readonly isCurrent: (asked: Session) => boolean;
  readonly onSignOut: () => void;
  readonly approving: Approving;
  readonly onApproving: (approving: Approving) => void;
  /** Reads tallied.json again, once a run has published: whether it could. */
  readonly onReload: () => Promise<boolean>;
}) {
  // tallied.yml as GitHub has it, read on each visit to the Overview and again after a start that didn't go: its
  // text, or why it couldn't be read.
  // Each answer carries which read it came from, so focus can wait for the read a failed start asked for.
  const [config, setConfig] = useState<
    ({ readonly text: string } | { readonly problem: string }) & { readonly read: number }
  >();
  const [reads, setReads] = useState(0);
  // The read a start that didn't go asked for, so its reason shows once that read is in.
  const [refusedAt, setRefusedAt] = useState<number | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void remoteConfig(siteOf(here()), session.token)
      .catch((error: unknown) => {
        // remoteConfig turns every failure into a problem; this is a last guard so the panel never hangs.
        console.error(error);
        return { ok: false, problem: UNREAD, signedOut: false } as const;
      })
      .then((remote) => {
        if (!live || !isCurrent(session)) return;
        if (!remote.ok && remote.signedOut) return onSignOut();
        setConfig(remote.ok ? { text: remote.text, read: reads } : { problem: remote.problem, read: reads });
      });
    return () => {
      live = false;
    };
  }, [session, isCurrent, onSignOut, reads]);
  const waiting = useMemo(
    () =>
      config !== undefined && "text" in config
        ? waitingChanges(config.text, file.settings, file.heldGroups)
        : undefined,
    [config, file],
  );

  // The state now, outside render: an answer that comes back for a run the page has moved on from is dropped.
  const latest = useRef(approving);
  latest.current = approving;
  // A start's refusal is news only on the visit it happened: leaving the Overview drops it, so it isn't announced again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the panel goes
  useEffect(
    () => () => {
      const now = latest.current;
      if (typeof now === "object" && "problem" in now) setApproving("idle");
    },
    [],
  );
  const started = isStarted(approving) ? approving : undefined;
  const sameRun = (runId: number | undefined) => {
    const now = latest.current;
    return isStarted(now) && now.runId === runId ? now : undefined;
  };

  // Follows a started run until it ends.
  const followed = started?.status === "running" ? started.runId : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: sameRun reads the latest state through a ref
  useEffect(() => {
    if (followed === undefined) return;
    const until = Date.now() + POLL_FOR_MS;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const state = await runState(siteOf(here()), session.token, followed).catch((error: unknown) => {
        console.error(error);
        return { ok: false, problem: "", signedOut: false } as const;
      });
      const now = sameRun(followed);
      if (!live || !isCurrent(session) || now === undefined) return;
      if (!state.ok) {
        // Signing out drops the run with the sign-in.
        if (state.signedOut) return onSignOut();
        // A failed ask isn't the run failing: the run is left to its page.
        setApproving({ ...now, status: "unknown" });
      } else if (!state.ended) {
        if (Date.now() > until) setApproving({ ...now, status: "unknown" });
        else timer = setTimeout(ask, POLL_MS);
      } else {
        setApproving({ ...now, status: state.succeeded ? "succeeded" : "failed" });
      }
    };
    timer = setTimeout(ask, POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [followed, session, isCurrent, onSignOut, setApproving]);

  // Once it has succeeded, reads tallied.json again, so the page says what it published.
  const toReread = started?.status === "succeeded" && started.reread === undefined;
  const rereadRun = started?.runId;
  // biome-ignore lint/correctness/useExhaustiveDependencies: sameRun reads the latest state through a ref
  useEffect(() => {
    if (!toReread) return;
    void onReload()
      .catch((error: unknown) => {
        console.error(error);
        return false;
      })
      .then((read) => {
        const now = sameRun(rereadRun);
        if (now?.status === "succeeded") setApproving({ ...now, reread: read ? "read" : "unread" });
      });
  }, [toReread, rereadRun, onReload, setApproving]);

  // Focus moves to the run's status when this panel starts one, so a screen reader hears it; not when the reader comes
  // back to the Overview while one is under way.
  const status = useRef<HTMLDivElement>(null);
  const startedHere = useRef(false);
  useEffect(() => {
    if (started !== undefined && startedHere.current) {
      startedHere.current = false;
      status.current?.focus();
    }
  });
  // When Done takes the status away, or a start that didn't go makes the list again without its button, focus goes to
  // the waiting list's heading, or the Overview's when there's none.
  const heading = useRef<HTMLHeadingElement>(null);
  // The read the panel waits for before it checks focus, after Done or a start that didn't go.
  const actedHere = useRef<number | undefined>(undefined);
  useEffect(() => {
    const after = actedHere.current;
    if (after === undefined || started !== undefined || config === undefined || config.read < after) return;
    actedHere.current = undefined;
    if (!focusLost()) return;
    if (heading.current === null) focusOverview();
    else heading.current.focus();
  });

  const changes = waiting?.ok === true ? waiting.changes : [];
  // Whether a start that didn't go is still waiting for the read it asked for.
  const awaiting = refusedAt !== undefined && (config === undefined || config.read < refusedAt);
  const runs = runsUrl(siteOf(here()));
  const start = async () => {
    if (approving === "starting" || config === undefined || !("text" in config)) return;
    setApproving("starting");
    const result = await startApprovingRun(siteOf(here()), session.token, config.text).catch((error: unknown) => {
      console.error(error);
      return { ok: false, problem: "The run couldn't be started. Try again.", signedOut: false } as const;
    });
    if (!isCurrent(session)) return;
    if (!result.ok) {
      // Signing out drops the panel with the sign-in.
      if (result.signedOut) return onSignOut();
      setApproving({ problem: result.problem });
      // tallied.yml may have changed: the list is made again from what GitHub has now.
      actedHere.current = reads + 1;
      setRefusedAt(reads + 1);
      setReads((n) => n + 1);
      return;
    }
    startedHere.current = true;
    setApproving({
      runId: result.runId,
      url: result.url,
      status: result.runId === undefined ? "unknown" : "running",
    });
  };

  if (started !== undefined) {
    const link = started.url ?? runs;
    const busy = started.status === "running" || (started.status === "succeeded" && started.reread === undefined);
    return (
      <div ref={status} tabIndex={-1} className={BOX}>
        <p role="status" className="type-label">
          {runMessage(started, waiting?.ok === true ? changes.length : config === undefined ? "checking" : "unknown")}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {link === undefined ? null : (
            <a href={link} className={LINK}>
              {started.url === undefined ? "Open the runs" : "Open the run"}
            </a>
          )}
          {busy ? null : (
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                actedHere.current = reads;
                setApproving("idle");
              }}
            >
              Done
            </button>
          )}
        </div>
      </div>
    );
  }
  // Why the last start didn't go, shown whatever the list became since.
  const refused = typeof approving === "object" && "problem" in approving ? approving.problem : undefined;
  if (config !== undefined && "problem" in config) {
    return (
      <Box
        heading="Waiting changes couldn't be checked."
        line={config.problem}
        refused={refused}
        headingRef={heading}
      />
    );
  }
  if (waiting?.ok === false) {
    return (
      <Box
        heading="tallied.yml has problems the run would refuse."
        line="Nothing can be approved until they're fixed."
        refused={refused}
        headingRef={heading}
      >
        <a href="#settings" className={LINK}>
          Open Settings to see where
        </a>
      </Box>
    );
  }
  if (changes.length === 0) {
    return refused === undefined || config === undefined ? null : (
      <Box
        heading="Nothing is waiting for your approval now."
        line="So nothing was started."
        refused={refused}
        headingRef={heading}
      />
    );
  }
  return (
    <section aria-labelledby="approval-heading" className={BOX}>
      <h2 id="approval-heading" ref={heading} tabIndex={-1} className="type-title">
        {changes.length === 1
          ? "1 change is waiting for your approval"
          : `${changes.length} changes are waiting for your approval`}
      </h2>
      <ul className="flex flex-col gap-2 type-label-mono text-muted">
        {changes.map((change) => (
          <li key={change}>{change}</li>
        ))}
      </ul>
      <p className="text-muted">
        Approve and run starts a run that publishes tallied.yml as it is on GitHub when the run starts. Changes not yet
        merged aren't included.
      </p>
      {/* Only once the list is made again from the read the refusal asked for, so it's announced once. */}
      {refused === undefined || awaiting ? null : (
        <p role="alert" className="type-label">
          {refused}
        </p>
      )}
      <p role="status" className="sr-only">
        {approving === "starting" ? "Starting the run" : ""}
      </p>
      <div>
        {/* aria-disabled rather than disabled while starting, so focus stays here. */}
        <button type="button" className={BUTTON} aria-disabled={approving === "starting"} onClick={() => void start()}>
          {approving === "starting" ? "Starting…" : "Approve and run"}
        </button>
      </div>
    </section>
  );
}

/** What the page says of a run it started, in the flow's words. */
export function runMessage(
  run: Pick<StartedRun, "status" | "reread">,
  /** How many changes still wait, or that tallied.yml is still being read, or couldn't be. */
  stillWaiting: number | "checking" | "unknown",
): string {
  switch (run.status) {
    case "running":
      return "Run started. It takes a few minutes; this updates when it ends.";
    case "unknown":
      return "Run started. Follow it on GitHub.";
    case "failed":
      return "The run didn't succeed. Open it on GitHub to see why, and what it published.";
    case "succeeded":
      if (run.reread === undefined) return "The run finished. Reading tallied.json again…";
      if (run.reread === "unread") {
        return "The run finished, but tallied.json couldn't be read again to check it. Reload the page in a minute.";
      }
      if (stillWaiting === "checking") return "The run finished. Checking what's still waiting…";
      if (stillWaiting === "unknown") {
        return "The run finished, but what's still waiting couldn't be checked. Open the run and read its summary.";
      }
      return stillWaiting === 0
        ? "Approved: the run published the waiting changes."
        : "The run finished, but changes are still waiting. Pages can take a few minutes to update: reload then, or open the run and read its summary.";
  }
}

/** A problem in the panel's place, announced as it appears, as Settings' problems are. */
function Box({
  heading,
  line,
  refused,
  headingRef,
  children,
}: {
  readonly heading: string;
  readonly line: string;
  /** Why the last start didn't go, when it didn't. */
  readonly refused?: string | undefined;
  /** The panel's heading ref, so focus can land here when a start that didn't go leaves this box. */
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly children?: ReactNode;
}) {
  // An alert only when it carries why a start didn't go; a problem found on opening the Overview is announced politely.
  return (
    <section role={refused === undefined ? "status" : "alert"} className={BOX}>
      <h2 ref={headingRef} tabIndex={-1} className="type-title">
        {heading}
      </h2>
      {refused === undefined ? null : <p className="type-label">{refused}</p>}
      <p className="text-muted">{line}</p>
      {children}
    </section>
  );
}
