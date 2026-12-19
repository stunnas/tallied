// Help at #help: a reference in seven topics (help-topics.ts), tied to the reader's own page. A status strip says when
// it last published, when it next does and what's waiting; the contents mark which topics need attention; and "On your
// page" lines say how each answer applies to theirs (help-setup.ts). Search, "I want to" and "Only my setup" narrow it
// (help-search.ts).
//
// Where the screen is roomy and tall enough, the page fits the window and its three columns scroll on their own: the contents and
// filters, the topic being read, and its "On this page" outline. Picking a section glides the reading column to it at
// the motion tokens' duration.slow and ease.standard (straight there with reduced motion), moves focus to its heading and marks it "You were looking for this". Below
// roomy, the columns stack and the window scrolls.
//
// It's its own file, help.js, loaded when it opens. It needs only tallied.json, which the Overview loads anyway, and
// opens with its general text when that can't be read. Once the owner signs in, it also reads tallied.yml
// (help-live.ts, in Settings' chunk). Where the screen is roomy but short, the columns sit side by side and the window
// scrolls, as below roomy.

import { CATCH_UP_MS, type DataFile, DEFAULTS, hourLabel } from "@tallied/core";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import { glide } from "./glide.ts";
import type { LiveRead } from "./help-live.ts";
import { type Filter, needCounts, pieces, search, shownSections, termOf } from "./help-search.ts";
import { placeOf, type Setup, setupOf, toDo } from "./help-setup.ts";
import { type Badge, type Block, MINUTES, type Need, TOPICS } from "./help-topics.ts";
import { useMedia } from "./media.ts";
import { pill } from "./pill.ts";

const NEEDS: readonly { readonly id: Need | "all"; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "fix", label: "Fix a problem" },
  { id: "change", label: "Make a change" },
  { id: "understand", label: "Understand" },
];
const NEED_TAG: Readonly<Record<Need, string>> = { fix: "Fix", change: "Change", understand: "Understand" };

/** A section's element ID, which the outline and the glide find it by. */
const sectionId = (topic: string, section: string) => `help-${topic}-${section}`;
const ARTICLE = "help-article";

/** The name app.js tells this file's chunk by (scripts/bundle.ts). */
export const CHUNK = "tallied:help";

const BOX = "rounded-lg border border-border bg-card p-5";
const SMALL_LABEL = "type-label-mono text-muted uppercase";
const LINK_BUTTON = `${TOUCH} cursor-pointer text-left type-label text-accent underline underline-offset-(--spacing-2)`;

/** Text with `code` in backticks, the search's words highlighted. */
function Rich({ text, query }: { readonly text: string; readonly query: string }) {
  return (
    <>
      {text.split("`").map((part, i) => {
        const marked = pieces(part, query).map((piece, j) =>
          piece.hit ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never reorder
            <mark key={j} className="rounded-sm bg-accent-soft text-accent-ink">
              {piece.text}
            </mark>
          ) : (
            piece.text
          ),
        );
        return i % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder
          <code key={i} className="type-label-mono wrap-anywhere text-text">
            {marked}
          </code>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder
          <span key={i}>{marked}</span>
        );
      })}
    </>
  );
}

function BadgeTag({ badge }: { readonly badge: Badge }) {
  return (
    <span
      className={`shrink-0 rounded-full border px-3 type-caption ${
        badge.tone === "warn" ? "border-help-warn text-text" : "border-border text-muted"
      }`}
    >
      {badge.text}
    </span>
  );
}

/** The day's hours, 0 to 23. */
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** The hourly wakes after the one that publishes that may still catch up: those inside the run's catch-up window. */
const CATCH_UPS = CATCH_UP_MS / 3_600_000 - 1;
/** The hours the chart labels under its bars. */
const LABELLED = [0, 6, 12, 18, 23];

/** A day's 24 wakes: the one that publishes, the catch-up wakes after it, and the rest, which stop at once. */
function Wakes({ setup }: { readonly setup: Setup }) {
  // The owner's own hour once tallied.yml is read and the run would take it; else the default.
  const own = setup.live !== undefined && !setup.live.refused;
  const hour = own ? (setup.live?.hour ?? DEFAULTS.scheduleHour) : DEFAULTS.scheduleHour;
  const kind = (h: number) => {
    const after = (h - hour + 24) % 24;
    return after === 0 ? "publish" : after <= CATCH_UPS ? "catch" : "rest";
  };
  const where = own ? `your hour, ${hourLabel(hour)}` : `${hourLabel(hour)}, the default hour`;
  return (
    // Not a figure with a caption: the chart's label says what the legend shows, so the legend isn't read twice.
    <div className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={`24 wakes a day, one an hour. The first wake after ${where}, publishes; the next ${CATCH_UPS} catch up if GitHub ran it late or skipped it; the rest stop after one short job.`}
        className="grid grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-1"
      >
        {HOURS.map((h) => {
          const k = kind(h);
          return (
            <span
              key={h}
              className={`block rounded-sm ${
                k === "publish" ? "h-7 bg-accent" : k === "catch" ? "h-6 catch-up-fill" : "h-4 bg-border"
              }`}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1 type-caption text-muted" aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h} className="overflow-visible text-center whitespace-nowrap">
            {LABELLED.includes(h) ? String(h).padStart(2, "0") : ""}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 type-caption text-muted" aria-hidden="true">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-accent" />
          Publishes
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm catch-up-fill" />
          Catches up if needed
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-border" />
          Stops after one short job
        </span>
      </div>
    </div>
  );
}

const FLOW = ["Edit in Settings", "Review and save", "A pull request", "You merge it", "The next run uses it"];

function Flow() {
  return (
    <ol className="flex flex-col gap-2 wide:flex-row wide:flex-wrap wide:items-center">
      {FLOW.map((step, i) => (
        <li key={step} className="flex items-center gap-2">
          <span className="flex items-center gap-2 type-label text-text">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border type-label-mono text-muted">
              {i + 1}
            </span>
            {step}
          </span>
          {i < FLOW.length - 1 ? (
            <span className="hidden text-muted wide:inline" aria-hidden="true">
              →
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** The hourly wakes' Actions minutes a month against GitHub Free's allowance (help-topics.ts' MINUTES). */
function Meter() {
  const free = MINUTES.free.toLocaleString("en-US");
  return (
    // As the day chart: the meter's label says both figures, so the caption under it is only drawn.
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`About ${MINUTES.used} of GitHub Free's ${free} minutes a month, about a third`}
        className="h-4 overflow-hidden rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${(MINUTES.used / MINUTES.free) * 100}%` }} />
      </div>
      <div className="flex justify-between type-caption text-muted" aria-hidden="true">
        <span>About {MINUTES.used} minutes a month</span>
        <span>GitHub Free: {free}</span>
      </div>
    </div>
  );
}

function BlockView({
  block,
  setup,
  query,
  onOpen,
}: {
  readonly block: Block;
  readonly setup: Setup;
  readonly query: string;
  readonly onOpen: (topic: string, section?: string) => void;
}): ReactNode {
  switch (block.kind) {
    case "p":
      return (
        <p className="type-body text-muted">
          <Rich text={block.text} query={query} />
        </p>
      );
    case "mine": {
      const text = block.say(setup);
      return text === undefined ? null : (
        <p className="flex flex-col gap-1 rounded-lg bg-accent-soft p-4 text-accent-ink">
          <span className="type-label-mono uppercase">On your page</span>
          <span className="type-body">{text}</span>
        </p>
      );
    }
    case "warn": {
      const text = block.say(setup);
      return text === undefined ? null : (
        <p className="flex flex-col gap-1 rounded-lg border border-help-warn bg-card p-4 text-text">
          <span className="type-label-mono uppercase">To do</span>
          <span className="type-body">{text}</span>
        </p>
      );
    }
    case "code":
      return (
        // The file's name is said once, as the scrolling box's name, not again as a figure and its caption.
        <div className="flex flex-col overflow-hidden rounded-md border border-border bg-card">
          <div className="border-b border-border px-4 py-2 type-caption text-muted" aria-hidden="true">
            {block.file}
          </div>
          <section
            aria-label={block.file}
            data-scrolls-sideways
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the box is reachable by Tab, so a keyboard can scroll it where long lines don't wrap.
            tabIndex={0}
            className="overflow-x-auto"
          >
            <pre className="p-4 type-label-mono text-text">
              <Rich text={block.text} query={query} />
            </pre>
          </section>
        </div>
      );
    case "steps":
      return (
        <ol className="flex list-decimal flex-col gap-2 pl-6 type-body text-muted">
          {block.items.map((item) => (
            <li key={item}>
              <Rich text={item} query={query} />
            </li>
          ))}
        </ol>
      );
    case "table":
      return (
        <section
          aria-label={block.label}
          data-scrolls-sideways
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the box is reachable by Tab, so a keyboard can scroll it where the table doesn't fit.
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full border-collapse text-left type-label">
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a fixed header
                  <th key={i} scope="col" className={`border-b border-border py-3 pr-5 ${SMALL_LABEL}`}>
                    {cell === "" ? <span className="sr-only">What</span> : cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map(([what, theirs, ours]) => (
                <tr key={what} className="align-top">
                  <th scope="row" className="border-b border-border py-3 pr-5 type-label text-text">
                    <Rich text={what} query={query} />
                  </th>
                  <td className="border-b border-border py-3 pr-5 text-muted">
                    <Rich text={theirs} query={query} />
                  </td>
                  <td className="border-b border-border py-3 text-text">
                    <Rich text={ours} query={query} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );
    case "cards":
      return (
        <ul className="grid grid-cols-1 gap-3 wide:grid-cols-2">
          {block.rows.map((row) => (
            <li key={row.name} className={`flex flex-col gap-1 ${BOX} p-4`}>
              <span className="type-title">
                <Rich text={row.name} query={query} />
              </span>
              <span className="type-label text-muted">
                <Rich text={row.about} query={query} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "wakes":
      return <Wakes setup={setup} />;
    case "flow":
      return <Flow />;
    case "meter":
      return <Meter />;
    case "link":
      return (
        <button type="button" className={LINK_BUTTON} onClick={() => onOpen(block.topic, block.section)}>
          {block.text} <span aria-hidden="true">→</span>
        </button>
      );
  }
}

/** The strip at the top: when the page last published, when it next does, its time zone, and what's waiting. */
function Status({
  setup,
  loading,
  signedIn,
  liveProblem,
  onOpen,
}: {
  readonly setup: Setup;
  readonly loading: boolean;
  readonly signedIn: boolean;
  /** Why tallied.yml couldn't be read with the sign-in, if it couldn't. */
  readonly liveProblem: string | undefined;
  readonly onOpen: (topic: string, section?: string) => void;
}) {
  const next = setup.next;
  const refused = setup.live?.refused === true;
  const waiting = setup.live?.waiting?.length ?? 0;
  const stale = setup.published?.stale === true;
  return (
    <section
      aria-label="Your page right now"
      className="glass flex flex-col gap-3 rounded-lg p-4 wide:flex-row wide:flex-wrap wide:items-center wide:gap-6"
    >
      {/* Each fact is its own paragraph, so a screen reader pauses between them rather than running them together. */}
      <p className="flex items-center gap-3 type-label">
        <span
          className={`size-3 shrink-0 rounded-full ${
            setup.published === undefined ? "bg-border" : stale ? "bg-status-stale" : "bg-status-fresh"
          }`}
          aria-hidden="true"
        />
        {setup.published !== undefined
          ? setup.published.text
          : loading
            ? "Reading tallied.json"
            : "tallied.json couldn't be read"}
      </p>
      <p className="type-label text-muted">
        {next !== undefined
          ? `Next: ${next}`
          : refused
            ? "Nothing publishes until tallied.yml is fixed"
            : signedIn
              ? (liveProblem ?? "Reading tallied.yml")
              : "Publishes once a day, from your hour"}
      </p>
      {setup.timezone === undefined ? null : (
        <p className="type-label text-muted">
          {setup.timezone.set ? `Days in ${placeOf(setup.timezone.name)}` : "Days in UTC"}
        </p>
      )}
      {toDo(setup) > 0 ? (
        <button
          type="button"
          className={`${TOUCH} cursor-pointer gap-3 rounded-full border border-help-warn px-4 type-label text-text wide:ml-auto wide:h-tab`}
          // A waiting change opens its section; a refused tallied.yml or a late page, Today's update didn't come.
          onClick={() => onOpen("trouble", waiting > 0 ? "waiting" : "missing")}
        >
          {waiting > 0
            ? `${waiting === 1 ? "1 change waits" : `${waiting} changes wait`} for your approval`
            : refused
              ? "The run would refuse tallied.yml"
              : "Your page is late"}{" "}
          <span className="text-accent underline underline-offset-(--spacing-2)">What is it?</span>
        </button>
      ) : null}
    </section>
  );
}

/**
 * Where to glide to: a section, or the top of the topic, and whether its heading then takes focus (not after a filter
 * changes, which keeps focus on the filter). `n` makes a second pick of the same place glide again.
 */
interface Jump {
  readonly id: string;
  readonly focus: boolean;
  readonly n: number;
}

export default function Help({
  focusHeading,
  file,
  loading,
  readLive,
  onSignOut,
}: {
  readonly focusHeading: boolean;
  /** The deployed tallied.json, once read; undefined while it loads or when it can't be. */
  readonly file: DataFile | undefined;
  readonly loading: boolean;
  /** Reads tallied.yml for the signed-in owner; undefined for a visitor. */
  readonly readLive: ((file: DataFile | undefined) => Promise<LiveRead>) | undefined;
  readonly onSignOut: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);

  // tallied.yml's answer: undefined while it's read (or for a visitor), then its facts or why it couldn't be read.
  const [read, setRead] = useState<LiveRead | undefined>(undefined);
  useEffect(() => {
    setRead(undefined);
    // Read once tallied.json has settled (read or not), whose approved settings say what's waiting, not before too.
    if (readLive === undefined || loading) return;
    let current = true;
    void readLive(file)
      .catch((error: unknown): LiveRead => {
        console.error(error);
        return { ok: false, signedOut: false, problem: "tallied.yml couldn't be read. Try again." };
      })
      .then((answer) => {
        if (!current) return;
        setRead(answer);
        if (!answer.ok && answer.signedOut) onSignOut();
      });
    return () => {
      current = false;
    };
  }, [readLive, file, loading, onSignOut]);

  const now = useMemo(() => new Date(), []);
  const live = read?.ok === true ? read.live : undefined;
  const setup = useMemo(() => setupOf(file, live, now), [file, live, now]);

  const [topicId, setTopicId] = useState(TOPICS[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [need, setNeed] = useState<Need | "all">("all");
  const [mine, setMine] = useState(true);
  // The section picked from the contents, the outline or a result: marked "You were looking for this".
  const [found, setFound] = useState<string | undefined>(undefined);
  const [jump, setJump] = useState<Jump | undefined>(undefined);
  // Where the columns sit side by side: the outline gets its own column, and the contents list the open topic's sections.
  const roomy = useMedia(ROOMY_MEDIA);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  // The reading column: a search's results, and a topic it leaves for, start at its top.
  const reader = useRef<HTMLDivElement>(null);

  const filter: Filter = { query, need, mine };
  const term = termOf(query);
  const searching = term !== "";
  // Starting or leaving a search starts the reading column from its top (before any glide below, which runs after).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the switch between results and a topic is when to reset
  useEffect(() => {
    if (reader.current !== null) reader.current.scrollTop = 0;
  }, [searching]);
  const hits = useMemo(() => search({ query, need, mine }, setup), [query, need, mine, setup]);
  const counts = useMemo(() => needCounts(mine, setup), [mine, setup]);
  const topic = TOPICS.find((t) => t.id === topicId) ?? TOPICS[0];
  const sections = topic === undefined ? [] : shownSections(topic, filter, setup);

  // Glides to the picked place once it's drawn (glide.ts), and moves focus to its heading, so a keyboard or screen
  // reader follows.
  useEffect(() => {
    if (jump === undefined) return;
    const target = document.getElementById(jump.id);
    if (target === null) return;
    const stop = glide(target, reader.current, still);
    if (jump.focus) target.querySelector<HTMLElement>("h2, h3")?.focus({ preventScroll: true });
    return stop;
  }, [jump, still]);

  const go = (id: string, focus = true) => setJump((was) => ({ id, focus, n: (was?.n ?? 0) + 1 }));
  const open = (next: string, section?: string) => {
    setTopicId(next);
    setQuery("");
    setFound(section);
    // A link to a section the filters hide clears them, so it shows.
    const to = TOPICS.find((t) => t.id === next);
    if (section !== undefined && to !== undefined && !shownSections(to, filter, setup).some((s) => s.id === section)) {
      setNeed("all");
      setMine(false);
    }
    go(section === undefined ? ARTICLE : sectionId(next, section));
  };

  const contents = (
    <nav aria-label="Help topics" className="flex flex-col gap-2">
      <h2 className={SMALL_LABEL}>Contents</h2>
      <ul className="flex flex-col gap-1">
        {TOPICS.map((t) => {
          const active = t.id === topic?.id && term === "";
          const badge = t.badge?.(setup);
          const shown = shownSections(t, filter, setup);
          return (
            <li key={t.id} className="flex flex-col">
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                className={`${TOUCH} cursor-pointer justify-between gap-3 rounded-md px-3 py-2 text-left type-label text-text aria-[current=true]:selected wide:min-h-tab`}
                onClick={() => open(t.id)}
              >
                <span>{t.title}</span>
                <span className="flex items-center gap-2">
                  {badge === undefined ? null : <BadgeTag badge={badge} />}
                  <span className="type-caption text-muted">
                    {shown.length}
                    <span className="sr-only"> {shown.length === 1 ? "section" : "sections"}</span>
                  </span>
                </span>
              </button>
              {active && roomy ? (
                <ul className="ml-3 flex flex-col border-l border-border pl-3">
                  {shown.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={`${TOUCH} cursor-pointer py-1 text-left type-label text-muted hover:text-text`}
                        onClick={() => open(t.id, s.id)}
                      >
                        {s.title}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );

  const filters = (
    <div className="flex flex-col gap-4">
      <label className="glass flex min-h-touch items-center gap-3 rounded-lg px-4 focus-within:outline-2 focus-within:outline-accent focus-within:outline-offset-(--spacing-1)">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5 shrink-0 text-muted"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          // Named here rather than by a hidden span in the label, which a screen reader also read out on its own.
          aria-label="Search help"
          placeholder="Search help"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
          }}
          // The ring is the box's, around the whole field.
          className="min-w-0 flex-1 bg-transparent py-3 type-body text-text outline-none placeholder:text-muted"
        />
      </label>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className={`${SMALL_LABEL} pb-2`}>I want to</legend>
        <div data-scrolls-sideways className="-mx-5 flex gap-2 overflow-x-auto px-5 wide:mx-0 wide:flex-wrap wide:px-0">
          {NEEDS.map((n) => (
            <button
              key={n.id}
              type="button"
              aria-pressed={need === n.id}
              className={pill(need === n.id, "px-4")}
              onClick={() => {
                setNeed(n.id);
                setFound(undefined);
                // Beside the reading column, it starts again from the top, and focus stays on the filter; on a phone
                // the filters stay in view.
                if (roomy) go(ARTICLE, false);
              }}
            >
              {n.label} {counts[n.id]}
              <span className="sr-only"> {counts[n.id] === 1 ? "section" : "sections"}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        role="switch"
        aria-checked={mine}
        className={`${TOUCH} cursor-pointer justify-between gap-3 text-left type-label text-text`}
        onClick={() => setMine((was) => !was)}
      >
        <span className="flex flex-col">
          Only my setup
          <span className="type-caption text-muted">Hides what doesn't apply to your page</span>
        </span>
        {/* Drawn as ui/switch.tsx's, which Settings uses, without its Radix code in this file. */}
        <span
          data-state={mine ? "checked" : "unchecked"}
          className="segment-track flex h-7 w-8 shrink-0 justify-start rounded-full p-1 data-[state=checked]:justify-end data-[state=checked]:bg-accent"
          aria-hidden="true"
        >
          <span className={`block aspect-square h-full rounded-full ${mine ? "bg-page" : "bg-text"}`} />
        </span>
      </button>
    </div>
  );

  const foundText =
    hits.length === 0 ? `Nothing found for “${query.trim()}”` : `${hits.length} found for “${query.trim()}”`;
  const results = (
    <section aria-labelledby="help-results" className="flex flex-col gap-5">
      <h2 id="help-results" tabIndex={-1} className="type-heading">
        {foundText}
      </h2>
      {hits.length === 0 ? (
        <p className="type-body text-muted">
          Try fewer words, or pick All under I want to{mine ? " and turn off Only my setup" : ""}.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {hits.map((hit) => (
            <li key={`${hit.topic.id}-${hit.section.id}`}>
              <button
                type="button"
                className={`flex w-full cursor-pointer flex-col gap-1 text-left ${BOX} p-4`}
                onClick={() => open(hit.topic.id, hit.section.id)}
              >
                <span className="type-caption text-muted">
                  {hit.topic.title} · {NEED_TAG[hit.section.need]}
                </span>
                <span className="type-title text-text">
                  <Rich text={hit.section.title} query={query} />
                </span>
                <span className="type-label text-muted">
                  <Rich text={hit.snippet} query={query} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const at = topic === undefined ? -1 : TOPICS.indexOf(topic);
  const previous = TOPICS[at - 1];
  const next = TOPICS[at + 1];

  const article =
    topic === undefined ? null : (
      <article id={ARTICLE} aria-labelledby="help-topic" className="flex scroll-mt-5 flex-col gap-6">
        <header className="flex flex-col gap-3">
          <h2 id="help-topic" tabIndex={-1} className="type-heading">
            {topic.title}
          </h2>
          <p className="type-body text-muted">{topic.intro}</p>
        </header>
        {roomy ? null : (
          <nav aria-label="On this page" className="flex flex-col gap-2">
            <h3 className={SMALL_LABEL}>On this page</h3>
            <ul className="flex flex-col">
              {sections.map((s) => (
                <li key={s.id}>
                  <button type="button" className={LINK_BUTTON} onClick={() => open(topic.id, s.id)}>
                    {s.title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {sections.length === 0 ? (
          <p className="type-body text-muted">
            Nothing here matches your filters. Pick All under I want to{mine ? ", or turn off Only my setup" : ""}.
          </p>
        ) : (
          sections.map((s) => (
            <section
              key={s.id}
              id={sectionId(topic.id, s.id)}
              aria-labelledby={`${sectionId(topic.id, s.id)}-title`}
              className={`flex scroll-mt-5 flex-col gap-4 ${found === s.id ? "rounded-lg border border-accent p-5" : "border-t border-border pt-5"}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <h3 id={`${sectionId(topic.id, s.id)}-title`} tabIndex={-1} className="type-title">
                  {s.title}
                </h3>
                <span className="rounded-full border border-border px-3 type-caption text-muted">
                  {NEED_TAG[s.need]}
                </span>
                {found === s.id ? (
                  <span className="rounded-full bg-accent-soft px-3 type-caption text-accent-ink">
                    You were looking for this
                  </span>
                ) : null}
              </div>
              {s.blocks.map((block, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a section's blocks never reorder
                <BlockView key={i} block={block} setup={setup} query="" onOpen={open} />
              ))}
            </section>
          ))
        )}
        <nav
          aria-label="More topics"
          className="flex flex-col gap-3 border-t border-border pt-5 wide:flex-row wide:justify-between"
        >
          {previous === undefined ? (
            <span />
          ) : (
            <button type="button" className={LINK_BUTTON} onClick={() => open(previous.id)}>
              <span aria-hidden="true">←</span> {previous.title}
            </button>
          )}
          {next === undefined ? null : (
            <button type="button" className={LINK_BUTTON} onClick={() => open(next.id)}>
              {next.title} <span aria-hidden="true">→</span>
            </button>
          )}
        </nav>
      </article>
    );

  const outline =
    topic === undefined || term !== "" ? null : (
      <nav aria-label="On this page" className="flex flex-col gap-2">
        <h2 className={SMALL_LABEL}>On this page</h2>
        <ul className="flex flex-col">
          {sections.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={found === s.id ? "location" : undefined}
                className={`${TOUCH} w-full cursor-pointer border-l border-border py-1 pl-3 text-left type-label text-muted hover:text-text aria-[current=location]:border-accent aria-[current=location]:text-text`}
                onClick={() => open(topic.id, s.id)}
              >
                {s.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    );

  return (
    <div className="flex flex-col gap-5 help-fit:min-h-0 help-fit:flex-1">
      <div className="flex flex-col gap-2">
        <h1 ref={heading} tabIndex={-1} className="type-heading">
          Help
        </h1>
        <p className="type-body text-muted">How your stats page runs, and where to change it.</p>
      </div>
      <Status
        setup={setup}
        loading={loading}
        signedIn={readLive !== undefined}
        liveProblem={read?.ok === false ? read.problem : undefined}
        onOpen={open}
      />
      {/* What a search found, said to a screen reader as it changes. */}
      <p role="status" className="sr-only">
        {searching ? foundText : ""}
      </p>
      <div className="flex flex-col gap-6 roomy:grid roomy:grid-cols-[var(--container-help-contents)_minmax(0,1fr)_var(--container-help-outline)] roomy:items-start roomy:gap-7 help-fit:min-h-0 help-fit:flex-1 help-fit:items-stretch">
        {/* Room inside the scrolling column, kept out of the layout, for the search box's focus ring. */}
        <div className="flex flex-col gap-6 help-fit:-m-2 help-fit:min-h-0 help-fit:overflow-y-auto help-fit:p-2">
          {filters}
          {/* On a phone a search's results come straight after the filters. */}
          <div className={term === "" ? "contents" : "hidden roomy:contents"}>{contents}</div>
        </div>
        <div ref={reader} className="help-fit:min-h-0 help-fit:overflow-y-auto help-fit:pr-3">
          {term === "" ? article : results}
          {/* Room after the last section, so it too can glide to the top of the column. */}
          <div aria-hidden="true" className="hidden help-fit:block help-fit:h-full" />
        </div>
        {roomy ? <div className="help-fit:min-h-0 help-fit:overflow-y-auto">{outline}</div> : null}
      </div>
    </div>
  );
}
