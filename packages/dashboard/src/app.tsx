// The dashboard's page: the shell and the Overview. One screen: the year's commits and four figures, the status line,
// then the stat deck, a tab per card showing that card as the run published it, with three figures beside it. Every
// page is public and read-only; the Card studio, Settings and signing in are planned.
//
// Classes are Tailwind's, over a theme made only from the token file (app.css says how): spacing steps are the token
// scale's (p-5 is 16px), and type-* is a whole type style. Unprefixed classes are a phone's; wide: is a tablet's and
// up, and roomy: is where the hero and the card panel sit side by side. Sizes in brackets are the page's own layout: widths,
// columns and control heights, which the token file has no scale for.

import type { DataFile } from "@tallied/core";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { type Loaded, load } from "./load.ts";
import { cardUrl, dataUrl, runsUrl, siteOf, snippetUrl } from "./site.ts";
import { loadAlts } from "./snippet.ts";
import { type DeckTab, deck, freshness, hero } from "./stats.ts";
import { tabFor } from "./tabs.ts";

const page = () => new URL(window.location.href);

/** A figure's row: a hairline above, its label, then its value. */
const ROW = "border-t border-border py-4";
const LABEL = "type-label-mono text-muted uppercase";
/** Links and controls are at least 44px tall on phones, for touch; tighter beside a pointer. */
const TOUCH = "inline-flex min-h-[2.75rem] items-center wide:min-h-0";
/** The deck's round previous and next buttons, beside the tabs where there's room; phones swipe the tabs instead. */
const ROUND = "glass hidden size-[2.5rem] cursor-pointer items-center justify-center rounded-full text-text wide:flex";
const CHEVRON = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** The Tallied mark, in the identity's fixed brand colors in both modes, as the logo always is. */
function Mark() {
  return (
    <svg width="28" height="28" viewBox="0 0 56 56" aria-hidden="true">
      <rect x="2" y="2" width="52" height="52" rx="12" fill="#2f4fe0" />
      <path d="M18 9v26a7 7 0 0 0 7 7h2" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
      <g stroke="#2f4fe0" strokeWidth="1.5">
        <line x1="13" y1="29" x2="23" y2="29" />
        <line x1="13" y1="34" x2="23" y2="34" />
      </g>
      <line x1="10.5" y1="21.5" x2="29.5" y2="19.2" stroke="#ff8a73" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}

function Header() {
  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-5 wide:grid-cols-[1fr_auto_1fr]">
      <span className="flex items-center gap-3">
        <Mark />
        <span className="wordmark">tallied</span>
      </span>
      <nav aria-label="Dashboard" className="glass flex gap-2 rounded-full p-2">
        <a
          href="./"
          aria-current="page"
          className={`${TOUCH} rounded-full px-5 py-3 type-label text-muted no-underline aria-[current=page]:bg-text/14 aria-[current=page]:text-text`}
        >
          Overview
        </a>
      </nav>
      <span className="hidden wide:block" />
    </header>
  );
}

function Status({ file }: { readonly file: DataFile }) {
  const fresh = freshness(file.generatedAt, new Date());
  const runs = runsUrl(siteOf(page()));
  return (
    <div
      className={`flex items-center gap-3 border-y border-border py-3 type-label-mono ${fresh.stale ? "text-text" : "text-muted"}`}
      role="status"
    >
      <span
        className={`size-3 shrink-0 rounded-full ${fresh.stale ? "bg-chart-4" : "bg-chart-3"}`}
        aria-hidden="true"
      />
      <span>{fresh.stale ? `${fresh.text}: the daily run may have stopped` : fresh.text}</span>
      {runs === undefined ? null : (
        <a href={runs} className={`${TOUCH} ml-auto type-label`}>
          Runs on GitHub
        </a>
      )}
    </div>
  );
}

function Deck({ tabs, alts }: { readonly tabs: readonly DeckTab[]; readonly alts: ReadonlyMap<string, string> }) {
  const [at, setAt] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = tabs[at] ?? tabs[0];
  if (tab === undefined) return null;
  const go = (i: number) => setAt((i + tabs.length) % tabs.length);
  // Arrow keys, Home and End move the selection and the focus with it, so the new tab is announced and in view.
  const onKey = (event: KeyboardEvent) => {
    const next = tabFor(event.key, at, tabs.length);
    if (next === undefined) return;
    event.preventDefault();
    go(next);
    buttons.current[next]?.focus();
  };
  return (
    <section aria-labelledby="deck-heading" className="flex flex-col gap-5">
      <h2 id="deck-heading" className="sr-only">
        Stats by card
      </h2>
      <div className="flex items-center gap-3">
        {/* Padding inside the scroller, taken back by the margin, keeps the focus ring from being clipped. */}
        <div
          role="tablist"
          aria-label="Card"
          className="-m-3 -mr-5 flex flex-1 gap-3 overflow-x-auto p-3 wide:mr-0 wide:flex-wrap wide:overflow-visible"
          onKeyDown={onKey}
        >
          {tabs.map((t, i) => (
            <button
              key={t.card}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.card}`}
              aria-selected={i === at}
              aria-controls="deck-panel"
              tabIndex={i === at ? 0 : -1}
              className={`h-[2.75rem] shrink-0 cursor-pointer whitespace-nowrap rounded-full px-5 type-label wide:h-[2.25rem] ${i === at ? "border border-text bg-text text-page" : "glass text-text"}`}
              onClick={() => go(i)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <span className={`${LABEL} hidden wide:inline`} aria-hidden="true">
          {at + 1} / {tabs.length}
        </span>
        <span className="sr-only" aria-live="polite">
          {`${tab.name}, ${at + 1} of ${tabs.length}`}
        </span>
        <button type="button" className={ROUND} aria-label="Previous card" onClick={() => go(at - 1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" {...CHEVRON} />
          </svg>
        </button>
        <button type="button" className={ROUND} aria-label="Next card" onClick={() => go(at + 1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 18l6-6-6-6" {...CHEVRON} />
          </svg>
        </button>
      </div>
      <div
        id="deck-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab.card}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the ARIA tabs pattern makes a panel with nothing focusable in it reachable by Tab.
        tabIndex={0}
        className="grid grid-cols-1 items-center gap-5 rounded-lg roomy:grid-cols-[minmax(0,47.5rem)_minmax(12rem,1fr)] roomy:gap-8"
      >
        <picture>
          {/* Below the wide breakpoint, the narrow card fits a phone's width without shrinking its text. */}
          <source media="(width < 54rem)" srcSet={cardUrl(page(), tab.card, "narrow").href} />
          <img
            className="block h-auto w-full"
            src={cardUrl(page(), tab.card).href}
            alt={alts.get(tab.card) ?? `${tab.name} card`}
            dir="auto"
          />
        </picture>
        {tab.facts.length === 0 ? null : (
          <dl className="wide:grid wide:grid-cols-3 wide:gap-x-6 roomy:block">
            {tab.facts.map((fact) => (
              <div key={fact.label} className={ROW}>
                <dt className={LABEL}>{fact.label}</dt>
                <dd className="mt-2 type-heading">{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

function Overview({ file, alts }: { readonly file: DataFile; readonly alts: ReadonlyMap<string, string> }) {
  const top = useMemo(() => hero(file), [file]);
  const tabs = useMemo(() => deck(file, alts.has("split")), [file, alts]);
  const login = siteOf(page()).owner;
  return (
    <>
      <section className="grid grid-cols-1 items-end gap-5 roomy:grid-cols-[minmax(0,1fr)_minmax(16rem,32.5rem)] roomy:gap-8">
        <div>
          <span className={LABEL}>{login === undefined ? "The past year" : `@${login} · the past year`}</span>
          {/* The heading says what the number is, so it reads whole in a list of headings. */}
          <h1>
            <span className="total block">{top.commits}</span>
            <span className="mt-4 block type-title">commits in the past year.</span>
          </h1>
          <p className="type-title text-muted">{top.repos}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 wide:grid-cols-4 roomy:grid-cols-2">
          {top.facts.map((fact) => (
            <div key={fact.label} className={ROW}>
              <dt className={LABEL}>{fact.label}</dt>
              <dd className="mt-2 type-heading">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Status file={file} />
      <Deck tabs={tabs} alts={alts} />
    </>
  );
}

function Problem({ problem, hint }: { readonly problem: string; readonly hint: string }) {
  const runs = runsUrl(siteOf(page()));
  return (
    <section className="glass max-w-[40rem] rounded-lg p-6" role="alert">
      <h1 className="mb-3 type-heading">{problem}</h1>
      <p className="mb-4 text-muted">{hint}</p>
      {runs === undefined ? null : (
        <a href={runs} className={TOUCH}>
          Open the runs
        </a>
      )}
    </section>
  );
}

const NO_ALTS: ReadonlyMap<string, string> = new Map();

export function App() {
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [alts, setAlts] = useState(NO_ALTS);
  useEffect(() => {
    // load() turns every failure into a problem it can show; the catch is a last guard so the page never hangs.
    void load(dataUrl(page()))
      .catch((): Loaded => ({ ok: false, problem: "The data file couldn't be read.", hint: "Reload the page." }))
      .then(setLoaded);
    void loadAlts(snippetUrl(page())).then(setAlts);
  }, []);
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="stage-glow pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto flex max-w-[83rem] flex-col gap-5 px-5 pt-5 pb-7 wide:px-9 wide:pt-6 wide:pb-8">
        <Header />
        <main className="flex flex-col gap-5" aria-busy={loaded === undefined}>
          {loaded === undefined ? (
            <p className="type-label-mono text-muted">Reading tallied.json</p>
          ) : loaded.ok ? (
            <Overview file={loaded.file} alts={alts} />
          ) : (
            <Problem problem={loaded.problem} hint={loaded.hint} />
          )}
        </main>
      </div>
    </div>
  );
}
