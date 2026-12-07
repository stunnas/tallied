// The dashboard's page: the Stage shell and the Overview. One screen: the year's commits and four figures, the status
// line, then the stat deck, a tab per card showing that card as the run published it, with three figures beside it.
// Every page is public and read-only; the Card studio, Settings and signing in come in later steps.

import type { DataFile } from "@tallied/core";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { type Loaded, load } from "./load.ts";
import { cardUrl, dataUrl, runsUrl, siteOf } from "./site.ts";
import { type DeckTab, deck, freshness, hero } from "./stats.ts";

const page = () => new URL(window.location.href);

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
    <header className="top">
      <span className="brand">
        <Mark />
        <span className="wordmark">tallied</span>
      </span>
      <nav aria-label="Dashboard" className="glass pill-nav">
        <a href="./" aria-current="page">
          Overview
        </a>
      </nav>
      <span />
    </header>
  );
}

function Status({ file }: { readonly file: DataFile }) {
  const fresh = freshness(file.generatedAt, new Date());
  const runs = runsUrl(siteOf(page()));
  return (
    <div className={`status${fresh.stale ? " stale" : ""}`} role="status">
      <span className="dot" aria-hidden="true" />
      <span>{fresh.stale ? `${fresh.text}: the daily run may have stopped` : fresh.text}</span>
      {runs === undefined ? null : (
        <a href={runs} className="runs">
          Runs on GitHub
        </a>
      )}
    </div>
  );
}

function Deck({ tabs }: { readonly tabs: readonly DeckTab[] }) {
  const [at, setAt] = useState(0);
  const tab = tabs[at] ?? tabs[0];
  if (tab === undefined) return null;
  const go = (i: number) => setAt((i + tabs.length) % tabs.length);
  // Arrow keys move along the tabs, as a tab list expects.
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft") go(at - 1);
    else return;
    event.preventDefault();
  };
  return (
    <section aria-label="Stats" className="deck">
      <div className="deck-bar">
        <div role="tablist" aria-label="Stat" className="tabs" onKeyDown={onKey}>
          {tabs.map((t, i) => (
            <button
              key={t.card}
              type="button"
              role="tab"
              id={`tab-${t.card}`}
              aria-selected={i === at}
              aria-controls="deck-panel"
              tabIndex={i === at ? 0 : -1}
              className={i === at ? "chip on" : "chip glass"}
              onClick={() => go(i)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <span className="counter">
          {at + 1} / {tabs.length}
        </span>
        <button type="button" className="round glass" aria-label="Previous stat" onClick={() => go(at - 1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <button type="button" className="round glass" aria-label="Next stat" onClick={() => go(at + 1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>
      <div id="deck-panel" role="tabpanel" aria-labelledby={`tab-${tab.card}`} className="panel">
        <picture>
          {/* On a phone, the narrow card reads better, as the README guidance says. */}
          <source media="(max-width: 860px)" srcSet={cardUrl(page(), tab.card, "narrow").href} />
          <img className="card" src={cardUrl(page(), tab.card).href} alt={`${tab.name} card`} />
        </picture>
        {tab.facts.length === 0 ? null : (
          <dl className="facts">
            {tab.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

function Overview({ file, split }: { readonly file: DataFile; readonly split: boolean }) {
  const top = useMemo(() => hero(file), [file]);
  const tabs = useMemo(() => deck(file, split), [file, split]);
  const login = siteOf(page()).owner;
  return (
    <main className="overview">
      <section className="hero">
        <div>
          <span className="label">{login === undefined ? "The past year" : `@${login} · the past year`}</span>
          <h1 className="total">{top.commits}</h1>
          <p className="lede">
            commits in the past year. <span className="muted">{top.repos}</span>
          </p>
        </div>
        <dl className="figures">
          {top.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Status file={file} />
      <Deck tabs={tabs} />
    </main>
  );
}

function Problem({ problem, hint }: { readonly problem: string; readonly hint: string }) {
  const runs = runsUrl(siteOf(page()));
  return (
    <main className="overview">
      <section className="problem glass" role="alert">
        <p className="problem-title">{problem}</p>
        <p className="muted">{hint}</p>
        {runs === undefined ? null : <a href={runs}>Open the runs</a>}
      </section>
    </main>
  );
}

/** The faint tally the contract asks for while loading. */
function Loading() {
  return (
    <main className="overview" aria-busy="true">
      <p className="loading">Reading tallied.json</p>
    </main>
  );
}

export function App() {
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [split, setSplit] = useState(false);
  useEffect(() => {
    void load(dataUrl(page())).then(setLoaded);
    // The Split card is published only once its first publish was approved; its tab shows when the card is there.
    const probe = new Image();
    probe.onload = () => setSplit(true);
    probe.src = cardUrl(page(), "split").href;
  }, []);
  return (
    <div className="stage">
      <div className="glow" aria-hidden="true" />
      <div className="frame">
        <Header />
        {loaded === undefined ? (
          <Loading />
        ) : loaded.ok ? (
          <Overview file={loaded.file} split={split} />
        ) : (
          <Problem problem={loaded.problem} hint={loaded.hint} />
        )}
      </div>
    </div>
  );
}
