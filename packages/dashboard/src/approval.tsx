// The Overview's Approve and run, for the signed-in owner only (approve.ts holds the rules): it reads tallied.yml from
// GitHub, lists the changes waiting for approval against the deployed tallied.json, and starts the approving run. The
// copy follows the flow's own words: "Approve and run", then "Run started", then the run's own result. Loaded only once
// someone has signed in, so a visitor's page never fetches it. With nothing waiting and no run under way, it shows
// nothing.

import type { DataFile } from "@tallied/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { runState, startApprovingRun, waitingChanges } from "./approve.ts";
import { TOUCH } from "./classes.ts";
import { remoteConfig } from "./settings-remote.ts";
import type { Session } from "./sign-in.ts";
import { here, runsUrl, siteOf } from "./site.ts";

/**
 * An approving run the page started, kept by app.tsx so it outlasts a visit to another page: starting it, following
 * it, how it ended, or why it couldn't start.
 */
export type Approving =
  | "idle"
  | "starting"
  | {
      readonly runId: number | undefined;
      readonly url: string | undefined;
      /** "running" while it's followed; "unknown" when GitHub gave no ID to follow, or it ran too long to wait for. */
      readonly state: "running" | "unknown" | "succeeded" | "failed";
      /** Whether tallied.json was read again once it succeeded, so the page says what it published. */
      readonly reloaded: boolean;
    }
  | { readonly problem: string };

/** How often a run is asked about, and for how long, past the workflow's own 30-minute limit on reading. */
const POLL_MS = 10_000;
const POLL_FOR_MS = 45 * 60_000;

const BUTTON = `${TOUCH} glass cursor-pointer justify-center rounded-full px-5 type-label text-text wide:h-tab aria-disabled:cursor-wait`;
const LINK = `${TOUCH} type-label underline underline-offset-(--spacing-2)`;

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
  /** Reads tallied.json again, once a run has published. */
  readonly onReload: () => Promise<void>;
}) {
  // tallied.yml as GitHub has it, read on each visit to the Overview and again after a start that didn't go: its
  // text, or why it couldn't be read.
  const [config, setConfig] = useState<{ readonly text: string } | { readonly problem: string } | undefined>();
  const [reads, setReads] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new read is when tallied.yml is read again
  useEffect(() => {
    let live = true;
    void remoteConfig(siteOf(here()), session.token).then((remote) => {
      if (!live || !isCurrent(session)) return;
      if (!remote.ok && remote.signedOut) onSignOut();
      setConfig(remote.ok ? { text: remote.text } : { problem: remote.problem });
    });
    return () => {
      live = false;
    };
  }, [session, isCurrent, onSignOut, reads]);
  const waiting = useMemo(
    () => (config !== undefined && "text" in config ? waitingChanges(config.text, file.settings) : undefined),
    [config, file],
  );

  // The run the page started, now: answers that come back for an earlier one are dropped.
  const latest = useRef(approving);
  latest.current = approving;
  const started = typeof approving === "object" && "state" in approving ? approving : undefined;
  const followed = started?.state === "running" ? started.runId : undefined;
  // Follows a started run until it ends.
  useEffect(() => {
    if (followed === undefined) return;
    const until = Date.now() + POLL_FOR_MS;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const state = await runState(siteOf(here()), session.token, followed);
      const now = latest.current;
      if (!live || !isCurrent(session) || typeof now !== "object" || !("state" in now) || now.runId !== followed)
        return;
      if (!state.ok) {
        if (state.signedOut) onSignOut();
        // A failed ask isn't the run failing: the run is left to its page.
        setApproving({ ...now, state: "unknown" });
      } else if (!state.ended) {
        if (Date.now() > until) setApproving({ ...now, state: "unknown" });
        else timer = setTimeout(ask, POLL_MS);
      } else {
        setApproving({ ...now, state: state.succeeded ? "succeeded" : "failed" });
      }
    };
    timer = setTimeout(ask, POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [followed, session, isCurrent, onSignOut, setApproving]);
  // Once it has succeeded, reads tallied.json again, so the page says what it published.
  const reloading = started?.state === "succeeded" && !started.reloaded ? started.runId : undefined;
  const succeeded = started?.state === "succeeded" && !started.reloaded;
  useEffect(() => {
    if (!succeeded) return;
    void onReload().then(() => {
      const now = latest.current;
      if (typeof now === "object" && "state" in now && now.runId === reloading && now.state === "succeeded") {
        setApproving({ ...now, reloaded: true });
      }
    });
  }, [succeeded, reloading, onReload, setApproving]);

  // Focus moves to the run's status when it starts, so a screen reader hears it.
  const status = useRef<HTMLDivElement>(null);
  const wasStarted = useRef(false);
  useEffect(() => {
    if (started !== undefined && !wasStarted.current) status.current?.focus();
    wasStarted.current = started !== undefined;
  });

  const changes = waiting?.ok === true ? waiting.changes : [];
  const runs = runsUrl(siteOf(here()));
  const start = async () => {
    if (approving === "starting" || config === undefined || !("text" in config)) return;
    setApproving("starting");
    const result = await startApprovingRun(siteOf(here()), session.token, config.text);
    if (!isCurrent(session)) return;
    if (!result.ok) {
      if (result.signedOut) onSignOut();
      setApproving({ problem: result.problem });
      // tallied.yml may have changed: the list is made again from what GitHub has now.
      setReads((n) => n + 1);
      return;
    }
    setApproving({
      runId: result.runId,
      url: result.url,
      state: result.runId === undefined ? "unknown" : "running",
      reloaded: false,
    });
  };

  if (started !== undefined) {
    const link = started.url ?? runs;
    return (
      <div
        ref={status}
        tabIndex={-1}
        role="status"
        className="flex max-w-problem flex-col gap-3 rounded-lg border border-border bg-card p-5"
      >
        <p className="type-label">{runMessage(started, changes.length)}</p>
        <div className="flex flex-wrap items-center gap-5">
          {link === undefined ? null : (
            <a href={link} className={LINK}>
              {started.url === undefined ? "Open the runs" : "Open the run"}
            </a>
          )}
          {started.state === "running" || (started.state === "succeeded" && !started.reloaded) ? null : (
            <button type="button" className={BUTTON} onClick={() => setApproving("idle")}>
              Done
            </button>
          )}
        </div>
      </div>
    );
  }
  if (config !== undefined && "problem" in config) {
    return <Box heading="Waiting changes couldn't be checked." lines={[config.problem]} />;
  }
  if (waiting?.ok === false) {
    return (
      <Box
        heading="tallied.yml has problems the run would refuse."
        lines={["Settings shows where. Nothing can be approved until they're fixed."]}
      />
    );
  }
  if (changes.length === 0) return null;
  return (
    <section
      aria-labelledby="approval-heading"
      className="flex max-w-problem flex-col gap-4 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="approval-heading" className="type-title">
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
      {typeof approving === "object" && "problem" in approving ? (
        <p role="alert" className="type-label">
          {approving.problem}
        </p>
      ) : null}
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
  run: { readonly state: "running" | "unknown" | "succeeded" | "failed"; readonly reloaded: boolean },
  stillWaiting: number,
): string {
  switch (run.state) {
    case "running":
      return "Run started. It takes a few minutes; this updates when it ends.";
    case "unknown":
      return "Run started. Follow it on GitHub.";
    case "failed":
      return "The run didn't finish, so nothing new was published. Open it to see why.";
    case "succeeded":
      if (!run.reloaded) return "The run finished. Reading tallied.json again…";
      return stillWaiting === 0
        ? "Approved: the run published the waiting changes."
        : "The run finished, but changes are still waiting. Pages can take a few minutes to update: reload then, or open the run and read its summary.";
  }
}

function Box({ heading, lines }: { readonly heading: string; readonly lines: readonly string[] }) {
  return (
    <section className="flex max-w-problem flex-col gap-2 rounded-lg border border-border bg-card p-5">
      <h2 className="type-label">{heading}</h2>
      {lines.map((line) => (
        <p key={line} className="text-muted">
          {line}
        </p>
      ))}
    </section>
  );
}
