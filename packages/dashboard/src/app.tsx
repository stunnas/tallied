// The dashboard's page: the shell and the Overview. One screen: the year's commits and four figures, the status line,
// then the stat deck: a tab per card showing that card as the run published it, with three figures beside it, then a
// Trophies tab with every trophy's tile (trophy-panel.tsx); and the Card studio at #studio (studio.tsx), loaded only
// when it opens; Settings at #settings (settings.tsx), loaded when it opens or for Approve and run or Help's read of
// tallied.yml; and Help at #help (help.tsx), loaded when it opens, a reference on how the site runs, tied to the
// reader's own page. Every page is
// public and read-only, except that the repo's owner can sign in to Settings, edit tallied.yml as a draft and save it
// as a pull request, and, once signed in, sees on the Overview what's waiting for approval and can start the approving
// run (approval.tsx).
//
// Classes are Tailwind's, over a theme made from the token file (app.css says how): spacing steps are the token
// scale's (p-5 is 16px), type-* is a whole type style, and the page's own sizes (max-w-page, h-touch, the card
// columns) are the token file's dashboard group. Unprefixed classes are a phone's; wide: is a tablet's and up, and
// roomy: is where the hero and the card panel sit side by side. Brackets add no sizes of their own: they hold fr and
// auto tracks, or arrange those values, as in the card columns' minmax().

import type { DataFile } from "@tallied/core";
import {
  Component,
  type KeyboardEvent,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Approving } from "./approval.tsx";
import { type Backdrop, pageTint, presetTint, saveBackdrop, savedBackdrop, type Tint } from "./backdrops.ts";
import { BackgroundMenu } from "./background-menu.tsx";
import { LABEL, TOUCH } from "./classes.ts";
import { focusLost } from "./focus.ts";
import { type Loaded, load } from "./load.ts";
import { MARK } from "./mark.ts";
import { useMedia } from "./media.ts";
import { pill } from "./pill.ts";
import type { Saving } from "./settings.tsx";
import type { Draft } from "./settings-draft.ts";
import { type KeptDraft, keepDraft, keptDraft } from "./settings-store.ts";
import { forget, keptSession, loadSignIn, type Session, thisBrowser } from "./sign-in.ts";
import { cardUrl, dataUrl, here, lookUrl, published, runsUrl, signInUrl, siteOf, snippetUrl } from "./site.ts";
import { loadAlts } from "./snippet.ts";
import { type DeckTab, deck, freshness, heldText, hero, type TrophyEntry, trophyEntries } from "./stats.ts";
import { type LookLoaded, loadLook } from "./studio-look.ts";
import { tabFor } from "./tabs.ts";
import { useScheme } from "./theme.ts";
import { ThemeMenu } from "./theme-menu.tsx";
import { TrophyPanel } from "./trophy-panel.tsx";

/** A figure's row: a hairline above, its label, then its value. */
const ROW = "border-t border-border py-4";
/** The deck's round previous and next buttons, beside the tabs where there's room; phones swipe the tabs instead. */
const ROUND = "glass hidden size-round cursor-pointer items-center justify-center rounded-full text-text wide:flex";
const CHEVRON = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** The Tallied mark (mark.ts), in its fixed colors in both modes (the token file's dashboard group). */
function Mark() {
  const { square, stroke, tallies, strike, stop } = MARK;
  const [x1, y1, x2, y2] = strike.line;
  return (
    <svg className="size-mark" viewBox={MARK.viewBox} aria-hidden="true">
      <rect
        x={square.x}
        y={square.y}
        width={square.size}
        height={square.size}
        rx={square.radius}
        className="fill-mark-square"
      />
      <path d={stroke.d} fill="none" className="stroke-mark-stroke" strokeWidth={stroke.width} strokeLinecap="round" />
      <g className="stroke-mark-stroke" strokeWidth={tallies.width} strokeLinecap="round">
        {tallies.lines.map(([a, b, c, d]) => (
          <line key={`${a},${b}`} x1={a} y1={b} x2={c} y2={d} />
        ))}
      </g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        className="stroke-mark-strike"
        strokeWidth={strike.width}
        strokeLinecap="round"
      />
      <circle cx={stop.cx} cy={stop.cy} r={stop.r} className="fill-mark-strike" />
    </svg>
  );
}

/**
 * The page the dashboard shows: the Overview, the Card studio at #studio, Settings at #settings or Help at #help (a
 * static site routes by its hash).
 */
type Page = "overview" | "studio" | "settings" | "help";
const pageOf = (hash: string): Page =>
  hash === "#studio" ? "studio" : hash === "#settings" ? "settings" : hash === "#help" ? "help" : "overview";

/** The classes that make the studio's page the window's height, with nothing to scroll, where it fits. */
const FITS = {
  page: "studio-fit:h-dvh",
  frame: "studio-fit:h-full",
  main: "studio-fit:min-h-0 studio-fit:flex-1",
} as const;

/** The same for Help where it's roomy and tall enough, whose columns then scroll on their own (help.tsx). */
const HELP_FITS = {
  page: "help-fit:h-dvh",
  frame: "help-fit:h-full",
  main: "help-fit:min-h-0 help-fit:flex-1",
} as const;

/** The same for Settings past the wide breakpoint where tall enough, whose open section then scrolls on its own. */
const SETTINGS_FITS = {
  page: "settings-fit:h-dvh",
  frame: "settings-fit:h-full",
  main: "settings-fit:min-h-0 settings-fit:flex-1",
} as const;

/** The classes that fit `page` to the window, for the pages that do. */
const fitsOf = (page: Page) =>
  page === "studio" ? FITS : page === "help" ? HELP_FITS : page === "settings" ? SETTINGS_FITS : undefined;

/** The page's title, for the tab and the history entry. */
const TITLES: Readonly<Record<Page, string>> = {
  overview: "Tallied",
  studio: "Card studio · Tallied",
  settings: "Settings · Tallied",
  help: "Help · Tallied",
};

// The Card studio's code (the card renderer and HarfBuzz) is its own file, studio.js, loaded when it opens:
// fetched as soon as the page is the studio, beside its data, rather than once the data is in.
const loadStudio = () => import("./studio.tsx");
const Studio = lazy(loadStudio);

// Help is its own file too, help.js, its seven topics' text loaded when it opens, so a visitor who never opens it
// doesn't download it.
const loadHelp = () => import("./help.tsx");
const Help = lazy(loadHelp);

// Settings is its own file too, settings.js, with tallied.yml's reader, loaded when it opens or when the Overview or
// Help opens while someone is signed in (for the Overview's Approve and run and Help's read of tallied.yml, which ride
// in it).
const loadSettings = () => import("./settings.tsx");
const Settings = lazy(loadSettings);
/**
 * Approve and run, loaded only when the Overview opens while someone is signed in, in Settings' chunk (settings.tsx
 * says why).
 */
const Approval = lazy(() => loadSettings().then((settings) => ({ default: settings.Approval })));

// An animated background is its own file too, backdrop.js, fetched the first time one is shown (CRT warp, by default)
// and never with the glow picked from the start. It's fetched as the page starts, beside app.js's own work, rather
// than once React first renders it.
const loadBackdrop = () => import("./backdrop-layer.tsx");
// The boundary shows nothing if it fails, and the glow stays; this only starts the download early.
if (savedBackdrop() !== "glow") loadBackdrop().catch(() => undefined);
const BackdropLayer = lazy(loadBackdrop);

/**
 * Shows `fallback` in place of its children when their script can't load or they throw while drawing, rather than
 * leaving a blank page: for the studio, a dropped connection or a run that published a new dashboard while this page
 * was open; for a background, nothing (the glow stays). Keyed by what it holds, a new pick tries again.
 */
class Boundary extends Component<
  { readonly children: ReactNode; readonly fallback: ReactNode },
  { readonly failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error(error);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Header({
  page,
  backdrop,
  onBackdrop,
}: {
  readonly page: Page;
  readonly backdrop: Backdrop;
  readonly onBackdrop: (backdrop: Backdrop) => void;
}) {
  return (
    // On a phone the pages' tabs take a row of their own under the wordmark and the Background menu.
    <header className="grid grid-cols-[1fr_auto] items-center gap-5 wide:grid-cols-[1fr_auto_1fr]">
      <span className="flex items-center gap-3">
        <Mark />
        <span className="type-wordmark">tallied</span>
      </span>
      <nav
        aria-label="Dashboard"
        className="glass col-span-2 row-start-2 flex gap-2 justify-self-center rounded-full p-2 wide:col-span-1 wide:col-start-2 wide:row-start-1"
      >
        <a
          href="#overview"
          aria-current={page === "overview" ? "page" : undefined}
          className={`${TOUCH} rounded-full px-5 py-3 type-label text-muted no-underline aria-[current=page]:selected`}
        >
          Overview
        </a>
        <a
          href="#studio"
          aria-current={page === "studio" ? "page" : undefined}
          className={`${TOUCH} rounded-full px-5 py-3 type-label text-muted no-underline aria-[current=page]:selected`}
        >
          Card studio
        </a>
        <a
          href="#settings"
          aria-current={page === "settings" ? "page" : undefined}
          className={`${TOUCH} rounded-full px-5 py-3 type-label text-muted no-underline aria-[current=page]:selected`}
        >
          Settings
        </a>
      </nav>
      <span className="flex justify-end gap-3 wide:col-start-3 wide:row-start-1">
        <a
          href="#help"
          title="Help"
          aria-current={page === "help" ? "page" : undefined}
          className="glass flex size-touch items-center justify-center rounded-full text-text no-underline"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className="size-5"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="sr-only">Help</span>
        </a>
        <BackgroundMenu value={backdrop} onChange={onBackdrop} />
        <ThemeMenu />
      </span>
    </header>
  );
}

function Status({ file }: { readonly file: DataFile }) {
  const fresh = freshness(file.generatedAt, new Date());
  const runs = runsUrl(siteOf(here()));
  return (
    <div
      className={`flex items-center gap-3 border-y border-border py-3 type-label-mono ${fresh.stale ? "text-text" : "text-muted"}`}
      role="status"
    >
      <span
        className={`size-3 shrink-0 rounded-full ${fresh.stale ? "bg-status-stale" : "bg-status-fresh"}`}
        aria-hidden="true"
      />
      <span>{fresh.stale ? `${fresh.text}: the daily run may have stopped` : fresh.text}</span>
      {runs === undefined ? null : (
        <a href={runs} className={`${TOUCH} ml-auto type-label underline underline-offset-(--spacing-2)`}>
          Runs on GitHub
        </a>
      )}
    </div>
  );
}

/** The deck's last tab, after the cards'. */
const TROPHIES_TAB = { card: "trophies", name: "Trophies" } as const;

function Deck({
  tabs: cardTabs,
  alts,
  trophies,
  generatedAt,
}: {
  readonly tabs: readonly DeckTab[];
  readonly alts: ReadonlyMap<string, string>;
  readonly trophies: readonly TrophyEntry[];
  /** When the data file was made, which the cards and trophy tiles are asked for by. */
  readonly generatedAt: string;
}) {
  // The card tabs, then Trophies.
  const tabs: readonly { readonly card: string; readonly name: string }[] = [...cardTabs, TROPHIES_TAB];
  const [at, setAt] = useState(0);
  // What the previous and next buttons announce; a tab that takes focus is announced by the screen reader itself.
  const [said, setSaid] = useState("");
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = tabs[at] ?? tabs[0];
  if (tab === undefined) return null;
  const cardTab = tab.card === TROPHIES_TAB.card ? undefined : cardTabs.find((t) => t.card === tab.card);
  const go = (i: number) => setAt(i);
  const step = (delta: number) => {
    const next = tabFor(delta < 0 ? "ArrowLeft" : "ArrowRight", at, tabs.length) ?? at;
    go(next);
    setSaid(`${tabs[next]?.name ?? ""}, ${next + 1} of ${tabs.length}`);
  };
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
              className={pill(i === at)}
              onClick={() => go(i)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <span className={`${LABEL} hidden wide:inline`} aria-hidden="true">
          {at + 1} / {tabs.length}
        </span>
        <span id="deck-said" className="sr-only" aria-live="polite">
          {said}
        </span>
        <button type="button" className={ROUND} aria-label="Previous card" onClick={() => step(-1)}>
          <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" {...CHEVRON} />
          </svg>
        </button>
        <button type="button" className={ROUND} aria-label="Next card" onClick={() => step(1)}>
          <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 18l6-6-6-6" {...CHEVRON} />
          </svg>
        </button>
      </div>
      <div
        id="deck-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab.card}`}
        // A card's panel has nothing focusable in it, so the ARIA tabs pattern makes it a Tab stop; the Trophies panel
        // starts with its filters, which are.
        tabIndex={cardTab === undefined ? undefined : 0}
        className={
          cardTab === undefined
            ? "rounded-lg"
            : "grid grid-cols-1 items-center gap-5 rounded-lg roomy:grid-cols-[minmax(0,var(--container-card))_minmax(var(--container-facts-min),1fr)] roomy:gap-8"
        }
      >
        {cardTab === undefined ? (
          <TrophyPanel entries={trophies} generatedAt={generatedAt} />
        ) : (
          <CardPanel tab={cardTab} alts={alts} generatedAt={generatedAt} />
        )}
      </div>
    </section>
  );
}

/** A card tab's panel: the card as the run published it, with three of its figures beside it. */
function CardPanel({
  tab,
  alts,
  generatedAt,
}: {
  readonly tab: DeckTab;
  readonly alts: ReadonlyMap<string, string>;
  /** When the data file was made, which every published image is asked for by (site.ts's published). */
  readonly generatedAt: string;
}) {
  return (
    <>
      <picture>
        {/* Below the wide breakpoint, the narrow card, never drawn wider than it is, so its text stays its size. */}
        <source media={NARROW_MEDIA} srcSet={published(cardUrl(here(), tab.card, "narrow"), generatedAt).href} />
        <img
          className="block h-auto w-full max-w-card-narrow wide:max-w-card"
          src={published(cardUrl(here(), tab.card), generatedAt).href}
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
    </>
  );
}

function Overview({
  file,
  alts,
  focusHeading,
  approval,
  notice,
}: {
  readonly file: DataFile;
  /** Approve and run, shown only to the signed-in owner. */
  readonly approval: ReactNode;
  /**
   * What the Overview's status line for screen readers announces, or undefined for a visitor, who has none. It's there
   * from the moment someone is signed in, so a message set later is read as a change.
   */
  readonly notice: string | undefined;
  readonly alts: ReadonlyMap<string, string>;
  /** Whether to move focus to the heading when the Overview opens, as it does when the reader comes from the studio. */
  readonly focusHeading: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);
  const top = useMemo(() => hero(file), [file]);
  const tabs = useMemo(() => deck(file, alts.has("split")), [file, alts]);
  const trophies = useMemo(() => trophyEntries(file), [file]);
  const held = heldText(file);
  const login = siteOf(here()).owner;
  return (
    <>
      <section className="grid grid-cols-1 items-end gap-5 roomy:grid-cols-[minmax(0,1fr)_minmax(var(--container-hero-figures-min),var(--container-hero-figures))] roomy:gap-8">
        <div>
          <span className={LABEL}>{login === undefined ? "The past year" : `@${login} · the past year`}</span>
          {/* The heading says what the number is, so it reads whole in a list of headings. */}
          <h1 ref={heading} tabIndex={-1}>
            <span className="type-total block">{top.commits}</span>{" "}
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
      {held === undefined ? null : <p className="type-body text-muted">{held}</p>}
      {/* display: contents, so the panel sits in the page's own column; the mark lets a sign-out tell focus was in it. */}
      <div data-approval className="contents">
        {approval}
      </div>
      {notice === undefined ? null : (
        <p role="status" className="sr-only">
          {notice}
        </p>
      )}
      <Deck tabs={tabs} alts={alts} trophies={trophies} generatedAt={file.generatedAt} />
    </>
  );
}

/** What the Overview says once GitHub ended the sign-in while Approve and run was asking it something. */
const SIGN_IN_ENDED = "Your sign-in has ended, so a run already started goes on without this page following it.";

/**
 * Where Approve and run was, once GitHub ended the sign-in: says so, and takes focus itself when focus was in the panel
 * that went, so a screen reader reads it. Otherwise the Overview's own status line (always there) announces it.
 */
function SignInEnded({ focus }: { readonly focus: boolean }) {
  const box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (focus && focusLost()) box.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <p ref={box} tabIndex={-1} className="max-w-problem rounded-lg border border-border bg-card p-5 type-label">
      {SIGN_IN_ENDED}{" "}
      <a href="#settings" className="underline underline-offset-(--spacing-2)">
        Sign in again from Settings
      </a>
    </p>
  );
}

function Problem({ problem, hint }: { readonly problem: string; readonly hint: string }) {
  const runs = runsUrl(siteOf(here()));
  return (
    <section className="max-w-problem rounded-lg border border-border bg-card p-6" role="alert">
      <h1 className="mb-3 type-heading">{problem}</h1>
      <p className="mb-4 text-muted">{hint}</p>
      {runs === undefined ? null : (
        <a href={runs} className={`${TOUCH} underline underline-offset-(--spacing-2)`}>
          Open the runs
        </a>
      )}
    </section>
  );
}

const NO_ALTS: ReadonlyMap<string, string> = new Map();

/** `signedIn` is the sign-in main.tsx just took from the address, if any. */
export function App({ signedIn }: { readonly signedIn?: Session | undefined } = {}) {
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);
  const [alts, setAlts] = useState(NO_ALTS);
  const [page, setPage] = useState<Page>(() => pageOf(window.location.hash));
  const [look, setLook] = useState<LookLoaded | undefined>(undefined);
  // Settings' draft of tallied.yml, kept here so it stays while the reader visits the other pages, and in this tab's
  // session storage (settings-store.ts), so a reload keeps it too. Settings opens it once a signed-in owner's
  // tallied.yml is read, or opens the kept one again; Discard and Sign out drop it, from storage too.
  const [draft, setDraft] = useState<Draft | undefined>(undefined);
  // Saving that draft (settings.tsx), kept here with it so it outlasts a visit to another page.
  const [saving, setSaving] = useState<Saving>("idle");
  // An approving run the Overview started (approval.tsx), kept here so it outlasts a visit to another page.
  const [approving, setApproving] = useState<Approving>("idle");
  // The owner's sign-in, kept in this tab (sign-in.ts), and where the sign-in Worker is, when the run published it.
  // The one just taken from the address counts even where storage kept the nonce but wouldn't take the session.
  const [session, setSession] = useState<Session | undefined>(() => signedIn ?? keptSession(thisBrowser()));
  // The draft kept before a reload, for Settings to open again until a draft opens: after that, Discard reads GitHub's
  // file. None without a sign-in, whose end removes it, and none for a sign-in just taken from the address: a new
  // sign-in starts from GitHub's file.
  const [keptAtStart] = useState<KeptDraft | undefined>(() => {
    const storage = thisBrowser().storage;
    if (session === undefined || signedIn !== undefined) {
      keepDraft(storage, undefined);
      return undefined;
    }
    return keptDraft(storage);
  });
  const kept = useRef(keptAtStart);
  const readKept = useCallback(() => kept.current, []);
  // Keeps the draft as it changes. A draft that goes (Discard, Sign out) is removed; until Settings has opened one,
  // the kept draft stays for it to open.
  const hadDraft = useRef(false);
  useEffect(() => {
    if (draft !== undefined) {
      kept.current = undefined;
      hadDraft.current = true;
      keepDraft(thisBrowser().storage, draft);
    } else if (hadDraft.current) {
      hadDraft.current = false;
      keepDraft(thisBrowser().storage, undefined);
    }
  }, [draft]);
  const [worker, setWorker] = useState<URL | undefined>(undefined);
  // The sign-in now, outside React's render, for Settings to check an answer from GitHub against when it arrives: one
  // asked for under a sign-in that has since ended (even by a Settings that has since closed) is dropped. Only Sign
  // out changes the sign-in after the page starts; anything else that sets it must set this too.
  const sessionNow = useRef(session);
  const signOut = useCallback(() => {
    sessionNow.current = undefined;
    forget(thisBrowser().storage);
    keepDraft(thisBrowser().storage, undefined);
    kept.current = undefined;
    setSession(undefined);
    setDraft(undefined);
    setSaving("idle");
    setApproving("idle");
  }, []);
  // Reads tallied.json again, once an approving run has published: whether it could. A failure keeps the file shown.
  const reload = useCallback(async () => {
    const again = await load(dataUrl(here())).catch((error: unknown): undefined => {
      console.error(error);
      return undefined;
    });
    if (again?.ok !== true) return false;
    setLoaded(again);
    return true;
  }, []);
  const isCurrent = useCallback((asked: Session) => sessionNow.current === asked, []);
  // Whether GitHub ended the sign-in while the Overview's Approve and run was asking it something, so the Overview says
  // so where the panel was. Sign out itself, in Settings, needs no message.
  // Whether focus was in the panel then, so the message takes it.
  const [endedOnOverview, setEndedOnOverview] = useState<{ readonly focus: boolean } | undefined>(undefined);
  const endOnOverview = useCallback(() => {
    const focus = document.activeElement?.closest("[data-approval]") != null;
    signOut();
    setEndedOnOverview({ focus });
  }, [signOut]);
  // Help's read of tallied.yml for the signed-in owner, in Settings' chunk (help-live.ts); none for a visitor.
  const readLive = useMemo(
    () =>
      session === undefined
        ? undefined
        : (file: DataFile | undefined) =>
            loadSettings().then((settings) => settings.readLive(siteOf(here()), session, file?.settings)),
    [session],
  );
  // Once the reader moves between the pages, the page they open takes focus, so a screen reader hears the change.
  const [moved, setMoved] = useState(false);
  const [backdrop, setBackdrop] = useState<Backdrop>(savedBackdrop);
  // The Card studio's chosen preset's colors while it's open, else undefined (the background then falls back as
  // backdrops.ts' Tint says).
  const [tint, setTint] = useState<Tint | undefined>(undefined);
  const scheme = useScheme();
  const light = scheme === "light";
  // Some backgrounds read the reduced-motion setting once, so a change mounts the background again.
  const still = useMedia("(prefers-reduced-motion: reduce)");
  // The page's own colors, read again only when the scheme changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scheme is when theme.css's colors change
  const pageColors = useMemo(pageTint, [scheme]);
  const pickBackdrop = useCallback((next: Backdrop) => {
    setBackdrop(next);
    saveBackdrop(next);
  }, []);
  useEffect(() => {
    const follow = () => {
      setPage(pageOf(window.location.hash));
      setMoved(true);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  useEffect(() => {
    document.title = TITLES[page];
  }, [page]);
  useEffect(() => {
    // The boundaries show a failure when the page renders; this only starts the download early.
    if (page === "studio") loadStudio().catch(() => undefined);
    if (page === "settings") loadSettings().catch(() => undefined);
    if (page === "help") loadHelp().catch(() => undefined);
    // The look is for the studio, for Settings' Languages, which signed out shows what the cards name, and for an
    // animated background, which takes its preset's colors elsewhere.
    if ((page !== "studio" && page !== "settings" && backdrop === "glow") || look !== undefined) return;
    // loadLook turns every failure into a problem it can show; the catch is a last guard so the page never hangs.
    void loadLook(lookUrl(here()), here())
      .catch((error: unknown): LookLoaded => {
        console.error(error);
        return { ok: false, problem: "cards/look.json couldn't be read.", hint: "Reload the page." };
      })
      .then(setLook);
  }, [page, look, backdrop]);
  useEffect(() => {
    // load() turns every failure into a problem it can show; the catch is a last guard so the page never hangs.
    void load(dataUrl(here()))
      .catch((error: unknown): Loaded => {
        console.error(error);
        return { ok: false, problem: "The data file couldn't be read.", hint: "Reload the page." };
      })
      .then(setLoaded);
    void loadAlts(snippetUrl(here())).then(setAlts);
    // No sign-in.json, or one that isn't a plain https address, means no Sign in.
    void loadSignIn(signInUrl(here())).then(setWorker);
  }, []);
  return (
    // The Card studio fits the window where it's wide and tall enough (studio-fit), so the page doesn't scroll: the
    // page is the window's height and the studio fills what the header leaves.
    <div className={`relative min-h-screen overflow-x-clip ${fitsOf(page)?.page ?? ""}`}>
      <div className="stage-glow pointer-events-none absolute inset-0" aria-hidden="true" />
      {backdrop === "glow" ? null : (
        <Boundary key={backdrop} fallback={null}>
          <Suspense fallback={null}>
            {/* Mounted again when reduced motion changes, which some backgrounds read only once. */}
            <BackdropLayer
              key={String(still)}
              backdrop={backdrop}
              // The studio's chosen preset; elsewhere the published look's (tallied.yml's), as the Overview's cards are.
              tint={tint ?? (look?.ok === true ? presetTint(look.look.cards.preset, scheme) : undefined) ?? pageColors}
              light={light}
            />
          </Suspense>
        </Boundary>
      )}
      <div
        className={`relative mx-auto flex max-w-page flex-col gap-5 px-5 pt-5 pb-7 wide:px-7 wide:pt-6 wide:pb-8 ${
          fitsOf(page)?.frame ?? ""
        }`}
      >
        <Header page={page} backdrop={backdrop} onBackdrop={pickBackdrop} />
        <main
          className={`flex flex-col gap-5 ${fitsOf(page)?.main ?? ""}`}
          aria-busy={page !== "help" && (loaded === undefined || (page === "studio" && look === undefined))}
        >
          {page === "help" ? (
            // Help opens even when tallied.json can't be read, with its general text.
            <Boundary
              fallback={
                <Problem
                  problem="Help couldn't be loaded."
                  hint="Reload the page: a run may have published a new dashboard since it opened."
                />
              }
            >
              <Suspense fallback={<p className="type-label-mono text-muted">Loading Help</p>}>
                <Help
                  focusHeading={moved}
                  file={loaded?.ok === true ? loaded.file : undefined}
                  loading={loaded === undefined}
                  readLive={readLive}
                  onSignOut={signOut}
                />
              </Suspense>
            </Boundary>
          ) : loaded === undefined ? (
            <p className="type-label-mono text-muted">Reading tallied.json</p>
          ) : !loaded.ok ? (
            <Problem problem={loaded.problem} hint={loaded.hint} />
          ) : page === "overview" ? (
            <Overview
              file={loaded.file}
              alts={alts}
              focusHeading={moved}
              notice={
                endedOnOverview !== undefined
                  ? endedOnOverview.focus
                    ? ""
                    : SIGN_IN_ENDED
                  : session === undefined
                    ? undefined
                    : ""
              }
              approval={
                session === undefined ? (
                  endedOnOverview === undefined ? null : (
                    <SignInEnded focus={endedOnOverview.focus} />
                  )
                ) : (
                  <Boundary fallback={null}>
                    <Suspense fallback={null}>
                      <Approval
                        file={loaded.file}
                        session={session}
                        isCurrent={isCurrent}
                        onSignOut={endOnOverview}
                        approving={approving}
                        onApproving={setApproving}
                        onReload={reload}
                      />
                    </Suspense>
                  </Boundary>
                )
              }
            />
          ) : page === "settings" ? (
            <Boundary
              fallback={
                <Problem
                  problem="Settings couldn't be loaded."
                  hint="Reload the page: a run may have published a new dashboard since it opened."
                />
              }
            >
              <Suspense fallback={<p className="type-label-mono text-muted">Loading Settings</p>}>
                <Settings
                  file={loaded.file}
                  look={look}
                  draft={draft}
                  kept={readKept}
                  onDraft={setDraft}
                  saving={saving}
                  onSaving={setSaving}
                  signIn={{ worker, session, isCurrent, onSignOut: signOut }}
                  focusHeading={moved}
                />
              </Suspense>
            </Boundary>
          ) : look === undefined ? (
            <p className="type-label-mono text-muted">Reading cards/look.json</p>
          ) : !look.ok ? (
            <Problem problem={look.problem} hint={look.hint} />
          ) : (
            <Boundary
              fallback={
                <Problem
                  problem="The Card studio couldn't be loaded."
                  hint="Reload the page: a run may have published a new dashboard since it opened."
                />
              }
            >
              <Suspense fallback={<p className="type-label-mono text-muted">Loading the Card studio</p>}>
                <Studio file={loaded.file} look={look.look} focusHeading={moved} onTint={setTint} />
              </Suspense>
            </Boundary>
          )}
        </main>
      </div>
    </div>
  );
}
