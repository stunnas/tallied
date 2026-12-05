/** @jsxImportSource @tallied/render-cards */
// The Projects card: the user's repos in the past year and their reach, in the layout its look names.
// - Signal, as its approved design draws it: repos with activity as the hero number, then a bar of active and quiet repos
//   with its legend, four figures (stars, followers, releases, test share), and a meta line under a rule. Wide, the hero
//   sits left of the bar, the legend and the four figures in a row, and the top public repos are listed under them.
// - Instrument, derived from the profile card's: a grid of six figures, then the bar and its legend, the top repos when
//   wide, and the meta line.
// - Ledger, derived from the profile card's: ruled rows for the six figures (wide, in two columns of three), then the bar
//   and its legend, the top repos under a "REPOS" label when wide, and the meta line.
//
// Repo-level figures (repos with activity, active and quiet, stars) cover public and named repos only; an unnamed
// private repo never enters them (core's metrics/reach-and-life.ts). Only public repos are listed by name. A quiet repo
// had activity of the user's in the year but none in the last `quietAfterDays` days (core's DORMANT_AFTER_DAYS); no
// repo data says whether a repo is archived, so the drawing's Archived isn't shown.
//
// It takes figures, not the data file: what each counts is core's job (core's cards/projects.ts, whose ProjectsFigures
// this mirrors; the Action's cards test keeps the two in step).

import { baseline, Line } from "../card/components.tsx";
import type { CardText } from "../card/fonts.ts";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { CARD, SPACE } from "../card/theme.ts";
import { barLegendTexts, barWithLegend, type LabelledPart } from "./shared/bar.tsx";
import {
  header,
  headerTexts,
  lineHeight,
  META_BREAK,
  meta,
  spacer,
  stack,
  type TitlePart,
  WORDMARKS,
  wordSplits,
} from "./shared/blocks.tsx";
import {
  besideHero,
  figureGrid,
  figureGridTexts,
  INSTRUMENT,
  type LabelledFigure,
  LEDGER_ROW,
  ledgerFigures,
  ledgerFigureTexts,
  ledgerHeading,
  ledgerSection,
  SIGNAL_BESIDE_X,
  SIGNAL_WIDE_HERO,
  signalHero,
  signalHeroTexts,
} from "./shared/layouts.tsx";
import { acrossOrScope, type ScopeLabel, scopedTitle, spokenLead, svgTitle } from "./shared/scope.ts";
import { compact, count, percent, plural } from "./shared/words.ts";

interface Shared {
  /** The days without activity after which a repo is quiet (core's DORMANT_AFTER_DAYS). */
  readonly quietAfterDays: number;
  readonly releases: number;
  /** Lines in test files out of all lines changed, 0 to 1; undefined with none shown. */
  readonly testShare: number | undefined;
}

/** A repo's state on its own card: active, quiet, or none with no activity in the year. */
export type RepoState = "active" | "quiet" | "none";

/**
 * Over all groups: public and named repos with activity, split into active (within the last `quietAfterDays` days)
 * and quiet, stars, followers, the top public repos and the repo count. For one repo (core's cards/scope.ts): its
 * state and stars. For a group: only releases and test share, since repos aren't counted by group.
 */
export type ProjectsFigures =
  | (Shared & {
      readonly scope?: undefined;
      readonly reposActive: number;
      readonly active: number;
      readonly quiet: number;
      readonly stars: number;
      readonly followers: number | undefined;
      /** Up to three public repos, most stars first, each with its stars and its releases in the year. */
      readonly top: readonly { readonly name: string; readonly stars: number; readonly releases: number }[];
      readonly repos: { readonly public: number; readonly private?: number };
    })
  | (Shared & {
      readonly scope: ScopeLabel & { readonly kind: "repo" };
      readonly state: RepoState;
      readonly stars: number;
    })
  | (Shared & { readonly scope: ScopeLabel & { readonly kind: "group" } });

interface Texts {
  readonly title: readonly TitlePart[];
  readonly hero: string;
  readonly heroCaption: string;
  /** Signal's four figures. */
  readonly figures: readonly LabelledFigure[];
  /** Instrument's and Ledger's six. */
  readonly allFigures: readonly LabelledFigure[];
  readonly parts: readonly LabelledPart[];
  readonly top: readonly { readonly name: string; readonly stars: string; readonly releases: string }[];
  readonly meta: string;
}

const REPOS = "REPOS";
/** A repo's stars as the list draws them, "1.2k stars"; the alt text says them in full. */
const stars = (n: number) => (n === 1 ? "1 star" : `${compact(n)} stars`);
const releaseCount = (n: number) => (n === 0 ? "No releases" : plural(n, "release", "releases"));

const STATE_WORDS: Readonly<Record<RepoState, string>> = { active: "Active", quiet: "Quiet", none: "No activity" };

function stateCaption(state: RepoState, days: number): string {
  const span = `in the last ${plural(days, "day", "days")}`;
  if (state === "active") return `activity of yours ${span}`;
  return state === "quiet" ? `none of yours ${span}` : "none of yours in the past year";
}

function textsOf(figures: ProjectsFigures): Texts {
  const tests = figures.testShare === undefined ? "—" : percent(figures.testShare);
  const releasesFigure = { label: "Releases", value: count(figures.releases) };
  const testsFigure = { label: "Test share", value: tests };
  const meta = `${acrossOrScope(figures.scope === undefined ? figures : { scope: figures.scope })} · test share by lines changed`;
  const title = scopedTitle("Projects", figures.scope);
  if (figures.scope?.kind === "group") {
    // Repos aren't counted by group: only what counts is drawn, releases leading.
    return {
      title,
      hero: count(figures.releases),
      heroCaption: `${figures.releases === 1 ? "release" : "releases"} in the past year`,
      figures: [testsFigure],
      allFigures: [releasesFigure, testsFigure],
      parts: [],
      top: [],
      meta,
    };
  }
  if (figures.scope?.kind === "repo" && "state" in figures) {
    const starsFigure = { label: "Stars", value: compact(figures.stars) };
    return {
      title,
      hero: STATE_WORDS[figures.state],
      heroCaption: stateCaption(figures.state, figures.quietAfterDays),
      figures: [starsFigure, releasesFigure, testsFigure],
      allFigures: [{ label: "State", value: STATE_WORDS[figures.state] }, starsFigure, releasesFigure, testsFigure],
      parts: [],
      top: [],
      meta,
    };
  }
  if (figures.scope !== undefined) throw new Error("a scoped Projects card needs its group or repo figures");
  const followers = figures.followers === undefined ? "—" : compact(figures.followers);
  const total = figures.active + figures.quiet;
  const share = (n: number) => (total === 0 ? 0 : n / total);
  return {
    title,
    hero: count(figures.reposActive),
    heroCaption: `public and named ${figures.reposActive === 1 ? "repo" : "repos"} with activity`,
    figures: [
      { label: "Stars", value: compact(figures.stars) },
      { label: "Followers", value: followers },
      releasesFigure,
      testsFigure,
    ],
    allFigures: [
      { label: "Repos with activity", value: count(figures.reposActive) },
      { label: "Quiet repos", value: count(figures.quiet) },
      { label: "Stars", value: compact(figures.stars) },
      { label: "Followers", value: followers },
      releasesFigure,
      testsFigure,
    ],
    parts: [
      // As the Pull requests card's merged and closed: active filled in the accent, quiet outlined in the muted text
      // color, so the two differ by shape as well as color where a preset's colors are close (Matrix, High contrast).
      { text: `Active ${count(figures.active)}`, share: share(figures.active), paint: "accent" },
      { text: `Quiet ${count(figures.quiet)}`, share: share(figures.quiet), paint: "text-muted", outline: true },
    ],
    top: figures.top.map((repo) => ({
      name: repo.name,
      stars: stars(repo.stars),
      releases: releaseCount(repo.releases),
    })),
    meta,
  };
}

function description(figures: ProjectsFigures): string {
  const tests = figures.testShare === undefined ? "not shown" : percent(figures.testShare);
  const releasesAndTests = `${plural(figures.releases, "release", "releases")}; test share, by lines changed, ${tests}`;
  const lead = spokenLead("Projects", figures.scope);
  if (figures.scope?.kind === "group") return `${lead}: ${releasesAndTests}. Repos and stars aren't counted by group.`;
  if (figures.scope?.kind === "repo" && "state" in figures) {
    const state =
      figures.state === "none"
        ? "no activity of yours in the past year"
        : `${figures.state}, with ${stateCaption(figures.state, figures.quietAfterDays)}`;
    return `${lead}: ${state}. ${plural(figures.stars, "star", "stars")}, ${releasesAndTests}.`;
  }
  if (figures.scope !== undefined) throw new Error("a scoped Projects card needs its group or repo figures");
  const top =
    figures.top.length === 0
      ? "No public repos to list."
      : `Top public repos: ${figures.top.map((r) => `${r.name}, ${plural(r.stars, "star", "stars")}, ${releaseCount(r.releases).toLowerCase()}`).join("; ")}.`;
  const followers =
    figures.followers === undefined ? "followers not shown" : plural(figures.followers, "follower", "followers");
  return `${lead}: ${plural(figures.reposActive, "public or named repo", "public and named repos")} with activity: ${count(figures.active)} active and ${count(figures.quiet)} quiet, with no activity in the last ${plural(figures.quietAfterDays, "day", "days")}. ${plural(figures.stars, "star", "stars")}, ${followers}, ${releasesAndTests}. ${top} ${acrossOrScope(figures, ", ")}.`;
}

export function projectsCard(figures: ProjectsFigures, look: CardLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures);
  return {
    look,
    title: svgTitle("projects", figures.scope),
    description: description(figures),
    texts: [
      ...layout.texts(t),
      ...barLegendTexts(t.parts),
      ...(look.width === "wide" ? topTexts(t) : []),
      ...wordSplits(t.meta, META_BREAK).map((text) => ({ style: "caption" as const, text })),
    ],
    layout: (ctx) => layout.draw(ctx, t, look),
  };
}

interface ProjectsLayout {
  texts(t: Texts): CardText[];
  draw(ctx: LayoutContext, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLook["layout"], ProjectsLayout>> = {
  signal: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.signal),
      ...signalHeroTexts(t.hero, t.heroCaption),
      ...figureGridTexts(t.figures),
    ],
    draw: signal,
  },
  instrument: {
    texts: (t) => [...headerTexts(t.title, WORDMARKS.instrument), ...figureGridTexts(t.allFigures)],
    draw: instrument,
  },
  ledger: {
    texts: (t) => [
      ...headerTexts(t.title, WORDMARKS.ledger),
      ...ledgerFigureTexts(t.allFigures),
      { style: "label-mono", text: REPOS },
    ],
    draw: ledger,
  },
};

/** The active and quiet bar, for a card over all groups only: a scoped card has nothing to split. */
const states = (ctx: LayoutContext, t: Texts, w: number): Layout[] =>
  t.parts.length === 0 ? [] : [barWithLegend(ctx, t.parts, w, "state-bar")];

function topTexts(t: Texts): CardText[] {
  return t.top.flatMap((repo) => [
    { style: "body" as const, text: repo.name },
    { style: "label-mono" as const, text: repo.stars },
    { style: "label-mono" as const, text: repo.releases },
  ]);
}

const ROW = { padY: SPACE[2], gap: SPACE[6] };

/**
 * The top public repos, one ruled row each: the name, then its stars and its releases in two columns at the right, each
 * as wide as its widest entry. A long name is cut; the figures always show. Nothing when there are none. `row` sets the
 * padding and band, Ledger's own in that layout so these rows match its figure rows.
 */
function topRepos(
  ctx: LayoutContext,
  t: Texts,
  w: number,
  row: { padY: number; band: number } = { padY: ROW.padY, band: lineHeight("body") },
): Layout {
  if (t.top.length === 0) return { height: 0, tree: null };
  const rows = t.top.map((repo) => ({
    name: repo.name,
    stars: ctx.fit("label-mono", repo.stars, w),
    releases: ctx.fit("label-mono", repo.releases, w),
  }));
  const releasesWidth = Math.max(...rows.map((r) => r.releases.width));
  const starsWidth = Math.max(...rows.map((r) => r.stars.width));
  const starsRight = w - releasesWidth - ROW.gap;
  const nameWidth = starsRight - starsWidth - ROW.gap;
  const rowHeight = row.padY * 2 + row.band + CARD.borderWidth;
  const inBand = (style: "body" | "label-mono") => baseline(style, row.padY + (row.band - lineHeight(style)) / 2);
  const trees = rows.map((r, i) => (
    <g transform={`translate(0 ${i * rowHeight})`}>
      <Line style="body" fitted={ctx.fit("body", r.name, nameWidth)} y={inBand("body")} />
      <Line
        style="label-mono"
        fitted={r.stars}
        x={starsRight}
        anchor="end"
        y={inBand("label-mono")}
        color="text.muted"
      />
      <Line style="label-mono" fitted={r.releases} x={w} anchor="end" y={inBand("label-mono")} color="text.muted" />
      <rect class="fill-border-subtle" y={rowHeight - CARD.borderWidth} width={w} height={CARD.borderWidth} />
    </g>
  ));
  return { height: t.top.length * rowHeight, tree: <>{trees}</> };
}

function signal(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const top = header(ctx, t.title, w, WORDMARKS.signal);
  if (look.width === "narrow") {
    return stack(
      [
        top,
        signalHero(ctx, t.hero, t.heroCaption, w),
        ...states(ctx, t, w),
        figureGrid(ctx, t.figures, w, 2),
        meta(ctx, t.meta, w, { breaks: true }),
      ],
      SPACE[4],
    );
  }
  const right = w - SIGNAL_BESIDE_X;
  const beside = stack([...states(ctx, t, right), figureGrid(ctx, t.figures, right, t.figures.length)], SPACE[4]);
  return stack(
    [
      top,
      besideHero(signalHero(ctx, t.hero, t.heroCaption, SIGNAL_WIDE_HERO), beside),
      topRepos(ctx, t, w),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    SPACE[4],
  );
}

function instrument(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  // Six figures sit three to a row wide, two even rows, where Instrument's four columns would leave two alone.
  const columns = look.width === "wide" ? 3 : INSTRUMENT.columns.narrow.grid;
  return stack(
    [
      header(ctx, t.title, w, WORDMARKS.instrument),
      figureGrid(ctx, t.allFigures, w, columns),
      ...states(ctx, t, w),
      ...(look.width === "wide" ? [topRepos(ctx, t, w)] : []),
      meta(ctx, t.meta, w, { breaks: true }),
    ],
    INSTRUMENT.gap,
  );
}

function ledger(ctx: LayoutContext, t: Texts, look: CardLook): Layout {
  const w = ctx.width;
  const repos =
    look.width === "wide" && t.top.length > 0 ? [ledgerSection(ctx, REPOS, w), topRepos(ctx, t, w, LEDGER_ROW)] : [];
  return stack(
    [
      ledgerHeading(ctx, t.title, w),
      ledgerFigures(ctx, t.allFigures, w, look.width),
      ...(t.parts.length === 0 ? [] : [spacer(SPACE[4]), ...states(ctx, t, w)]),
      ...repos,
      spacer(SPACE[3]),
      meta(ctx, t.meta, w, { ruled: false, breaks: true }),
    ],
    0,
  );
}
