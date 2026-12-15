// Help at #help: questions and answers about how the site runs, each a disclosure (details and summary) the browser
// opens and closes itself, so it works by keyboard and with a screen reader without code of its own. It's part of
// app.js, not a chunk of its own: it's small, and app.js loads exactly the studio's, Settings' and the backdrop's
// chunks on demand. Every answer says what the site does and where to change it; none reads the data file.
import { type ReactNode, useEffect, useRef } from "react";

/** One question and its answer. `open` shows the answer when the page opens. */
function Question({
  id,
  question,
  open = false,
  children,
}: {
  readonly id: string;
  readonly question: string;
  readonly open?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <details id={id} open={open} className="group border-t border-border py-5">
      <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between gap-4 type-title wide:min-h-tab [&::-webkit-details-marker]:hidden">
        {question}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5 shrink-0 text-muted group-open:rotate-45"
        >
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </summary>
      <div className="flex flex-col gap-3 pt-3 type-body text-muted">{children}</div>
    </details>
  );
}

const Code = ({ children }: { readonly children: ReactNode }) => (
  <code className="whitespace-nowrap type-label-mono text-text">{children}</code>
);

const Block = ({ children }: { readonly children: string }) => (
  <pre className="overflow-x-auto rounded-md border border-border bg-card p-4 type-label-mono text-text">
    {children}
  </pre>
);

export function Help({ focusHeading }: { readonly focusHeading: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);
  return (
    <div className="flex max-w-problem flex-col gap-5">
      <h1 ref={heading} tabIndex={-1} className="type-heading">
        Help
      </h1>
      <p className="type-body text-muted">How your stats page runs, and where to change it.</p>
      <div className="flex flex-col">
        <Question id="help-when" question="When does my stats page update?" open>
          <p>
            Once a day. The workflow wakes every hour, and a wake publishes only once your hour has come since the last
            publish: Settings › Schedule › Publishes from, 06:00 in your time zone until you change it. A wake that
            isn't due stops after its first short job, and one GitHub starts late or skips is caught up by the next.
          </p>
        </Question>
        <Question id="help-cost" question="What do the hourly wakes cost?">
          <p>
            On a public repo, nothing: GitHub Actions minutes are free there. On a private repo they count against your
            account's minutes. GitHub counts each job as at least a minute, so the wakes that aren't due use about 23
            minutes a day, roughly 700 a month, about a third of GitHub Free's 2,000.
          </p>
          <p>
            To spend less, have the workflow wake once a day instead (below): it then runs at that one time, whatever
            the hour in Settings says.
          </p>
        </Question>
        <Question id="help-change-time" question="How do I change when it publishes?">
          <p>Three ways, from the simplest:</p>
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li>
              In Settings › Schedule, pick the hour under Publishes from, then save. That opens a pull request changing
              tallied.yml; once you merge it, the next wake uses it.
            </li>
            <li>
              Edit <Code>tallied.yml</Code> yourself, on GitHub or in a clone:
              <Block>{"schedule:\n  hour: 22"}</Block>
            </li>
            <li>
              Edit the workflow, <Code>.github/workflows/tallied.yml</Code>: its <Code>cron</Code> line says when it
              wakes, in UTC. <Code>"17 * * * *"</Code> wakes every hour; <Code>"17 6 * * *"</Code> wakes once a day at
              06:17 UTC, and then the hour in Settings no longer matters.
            </li>
          </ul>
          <p>
            Settings can't change the workflow file, by design: the sign-in App has no Workflows permission, so a
            sign-in that ever leaked couldn't change what your runs do with your keys.
          </p>
        </Question>
        <Question id="help-late" question="Why didn't today's update come?">
          <p>
            GitHub starts scheduled runs late when it's busy and sometimes skips one; the next hourly wake catches up.
            Open your repo's Actions tab: a wake that wasn't due shows its other jobs as skipped, and its summary says
            why. If nothing publishes for 36 hours, the freshness alarm's run fails and GitHub emails you.
          </p>
        </Question>
        <Question id="help-settings" question="When do changes in Settings take effect?">
          <p>
            Saving opens a pull request on tallied.yml; nothing changes until you merge it. The next run then uses it,
            except changes that would publish more, such as a new source or a private repo named, which wait for your
            approval: Approve and run on the Overview, or the workflow's "Approve waiting changes" box.
          </p>
        </Question>
      </div>
    </div>
  );
}
