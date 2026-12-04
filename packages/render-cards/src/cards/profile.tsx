/** @jsxImportSource @tallied/render-cards */
// The profile card in the Signal layout, as its approved design draws it: a header with the login and the wordmark, the
// hero number (commits in the past year), pills for PRs merged, reviews and the current streak, the languages as a bar
// and a legend, an optional row of up to three trophies, and a meta line under a rule. Narrow, it's one column; wide,
// the hero sits left of the pills, bar and legend, with the trophies and the meta line under both. With trophies shown,
// the streak pill drops its play-colored outline, so the badges are the card's one play color. Every gap and padding
// comes from the space scale (theme.ts's SPACE), the badge box's corners from RADIUS; pills and badges are round-ended,
// and the wide card's hero column is a fixed width (WIDE_HERO).
//
// It takes figures, not the data file: what each figure counts is core's job (core's cards/profile.ts, whose
// ProfileFigures this mirrors; the Action's profile-card test keeps the two in step).
// Each language's legend mark is its logo where it has one (language-logos.ts says how each may be drawn): tinted in
// its chart color, or in black or white, or in its own colors (the original unchanged, or a one-color logo's shape in
// its color), with any trademark symbol its owner requires after the name; the last two carry the chart color as a
// bar under the logo. A language with no logo, and Other, keep the three-dot
// mark, as does a full-color logo in a mode none of its colors shows in. A logo whose licence asks for credit puts it
// in the card's <metadata>.

import { baseline, Line, type LinePart } from "../card/components.tsx";
import type { CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import type { CardMode } from "../card/theme.ts";
import { type ColorRole, RADIUS, SPACE, STYLES, slug, type TypeStyle } from "../card/theme.ts";
import { jsx } from "../jsx/jsx-runtime.ts";
import type { Child } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { LANGUAGE_LOGOS, type LanguageLogo, type LogoNode, type OwnColorLogo } from "./language-logos.ts";
import { type IconShape, TROPHY_ICONS } from "./trophy-icons.ts";

export interface ProfileFigures {
  /** The GitHub login the card is for, without "@". */
  readonly login: string;
  readonly commits: number;
  readonly prsMerged: number;
  readonly reviews: number;
  /** The current streak, in days. */
  readonly streak: number;
  /** Up to four languages and Other, largest first and Other last, each with its share from 0 to 1. */
  readonly languages: readonly { readonly name: string; readonly share: number }[];
  /** The trophies to show, up to three, in order. */
  readonly trophies: readonly { readonly id: string; readonly name: string }[];
  /** Public repos counted, and private ones only when the user publishes how many (private.showCount). */
  readonly repos: { readonly public: number; readonly private?: number };
}

export type ProfileLook = CardLook;

/** The chart colors: one per language in order, and the last always Other's. */
export const LANGUAGE_COLORS: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

const GAP = SPACE[4];
const PILL = { padX: SPACE[3], padY: SPACE[2], gap: SPACE[3] };
const BAR = { height: SPACE[3], gap: SPACE[1] };
const BADGE = {
  box: SPACE[6],
  icon: SPACE[4],
  padY: SPACE[1],
  padLeft: SPACE[2],
  padRight: SPACE[3],
  gap: SPACE[3],
  between: SPACE[3],
};
const LEGEND = {
  mark: SPACE[4],
  markGap: SPACE[3],
  colGap: SPACE[4],
  rowGap: SPACE[2],
  under: SPACE[1],
  underGap: SPACE[1],
  /** A trademark symbol: a caption scaled to fit the gap before the name, just clear of the logo. */
};
/** The wide card's hero column, wide enough for a six-digit count at the hero size. */
const WIDE_HERO = 260;

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
const lineHeight = (style: TypeStyle) => STYLES[style].lineHeight;
const percent = (share: number) => (share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

/** A language's chart color: Other (core's OTHER_LANGUAGE, by name) always takes the last; the rest theirs in order. */
function chartColor(name: string, index: number): ColorRole {
  const last = LANGUAGE_COLORS.length - 1;
  return LANGUAGE_COLORS[name === "Other" ? last : Math.min(index, last - 1)] ?? "chart.5";
}

/** Everything the card writes, worked out once. */
interface Texts {
  readonly loginBefore: string;
  readonly loginAfter: string;
  readonly wordmark: string;
  readonly hero: string;
  readonly heroCaption: string;
  readonly pills: readonly { readonly text: string; readonly outlined: boolean }[];
  readonly languages: readonly {
    readonly text: string;
    readonly share: number;
    readonly color: ColorRole;
    readonly logo: LanguageLogo | undefined;
  }[];
  readonly trophies: readonly string[];
  readonly meta: string;
}

function textsOf(figures: ProfileFigures): Texts {
  const outlined = figures.trophies.length === 0;
  // A language with no share draws nothing in the bar, so it's left out of the legend too, and colors stay in step.
  const shown = figures.languages.filter((l) => l.share > 0);
  return {
    loginBefore: "@",
    loginAfter: " · past year",
    wordmark: "tallied",
    hero: count(figures.commits),
    heroCaption: `${figures.commits === 1 ? "commit" : "commits"} in the past year`,
    pills: [
      { text: plural(figures.prsMerged, "PR merged", "PRs merged"), outlined: false },
      { text: plural(figures.reviews, "review", "reviews"), outlined: false },
      { text: `${count(figures.streak)}-day streak`, outlined },
    ],
    languages: shown.map((l, i) => {
      const logo = Object.hasOwn(LANGUAGE_LOGOS, l.name) ? LANGUAGE_LOGOS[l.name] : undefined;
      // A trademark symbol the logo's owner requires follows the name, in the legend and the alt text alike.
      const mark = logo?.color === "own" ? (logo.mark ?? "") : "";
      return { text: `${l.name}${mark} ${percent(l.share)}`, share: l.share, color: chartColor(l.name, i), logo };
    }),
    trophies: figures.trophies.map((t) => t.name),
    meta: metaText(figures.repos),
  };
}

function metaText(repos: ProfileFigures["repos"]): string {
  return repos.private === undefined
    ? `${plural(repos.public, "public repo", "public repos")} · private work counted, not named`
    : `${plural(repos.public + repos.private, "repo", "repos")} · ${count(repos.private)} private, counted, not named`;
}

/** Everything the card says, in words, for its <desc> and alt text, read as sentences rather than as the card's "·" lists. */
function description(figures: ProfileFigures, t: Texts): string {
  const languages = t.languages.length === 0 ? "no languages yet" : t.languages.map((l) => l.text).join(", ");
  const trophies = t.trophies.length === 0 ? "" : ` Trophies: ${t.trophies.join(", ")}.`;
  const commits = plural(figures.commits, "commit", "commits");
  const pills = t.pills.map((p) => p.text).join(", ");
  const meta =
    figures.repos.private === undefined
      ? `${plural(figures.repos.public, "public repo", "public repos")} (private work counted, not named)`
      : `${plural(figures.repos.public + figures.repos.private, "repo", "repos")}, ${count(figures.repos.private)} of them private (counted, not named)`;
  return `@${figures.login}, past year: ${commits}, ${pills}. Languages: ${languages}.${trophies} ${meta}.`;
}

export function profileCard(figures: ProfileFigures, look: ProfileLook): CardSpec {
  const t = textsOf(figures);
  return {
    look,
    title: `Tallied profile card for @${figures.login}`,
    description: description(figures, t),
    // A credit travels only with a logo the card draws: not with one shown as three dots in this card's mode.
    credits: [
      ...new Set(
        t.languages.flatMap((l) =>
          l.logo?.credit === undefined || !drawnIn(l.logo, look.mode) ? [] : [l.logo.credit],
        ),
      ),
    ],
    texts: [
      { style: "label", text: t.loginBefore },
      { style: "label", text: figures.login },
      { style: "label", text: t.loginAfter },
      { style: "label", text: t.wordmark },
      { style: "hero-figure", text: t.hero },
      { style: "caption", text: t.heroCaption },
      ...t.pills.map((p) => ({ style: "caption" as const, text: p.text })),
      ...t.languages.map((l) => ({ style: "figure" as const, text: l.text })),
      ...t.trophies.map((text) => ({ style: "caption" as const, text })),
      { style: "caption", text: t.meta },
    ],
    layout: (ctx) => (look.width === "wide" ? wide(ctx, figures, t, look.mode) : narrow(ctx, figures, t, look.mode)),
  };
}

function stack(blocks: readonly Layout[], gap = GAP): Layout {
  let y = 0;
  const trees: Child[] = [];
  for (const [i, block] of blocks.entries()) {
    if (i > 0) y += gap;
    trees.push(<g transform={`translate(0 ${y})`}>{block.tree}</g>);
    y += block.height;
  }
  return { height: y, tree: <>{trees}</> };
}

function narrow(ctx: LayoutContext, figures: ProfileFigures, t: Texts, mode: CardMode): Layout {
  const w = ctx.width;
  const blocks = [header(ctx, figures, t, w), hero(ctx, t, w), pills(ctx, t, w), bar(t, w)];
  if (t.languages.length > 0) blocks.push(legend(ctx, t, w, 2, mode));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t, w));
  return stack(blocks);
}

function wide(ctx: LayoutContext, figures: ProfileFigures, t: Texts, mode: CardMode): Layout {
  const w = ctx.width;
  const columnX = WIDE_HERO + SPACE[6];
  const right = w - columnX;
  const column = stack(
    [pills(ctx, t, right), bar(t, right), ...(t.languages.length > 0 ? [legend(ctx, t, right, 3, mode)] : [])],
    SPACE[4],
  );
  const left = hero(ctx, t, WIDE_HERO);
  const height = Math.max(left.height, column.height);
  const middle: Layout = {
    height,
    tree: (
      <>
        <g transform={`translate(0 ${(height - left.height) / 2})`}>{left.tree}</g>
        <g transform={`translate(${columnX} ${(height - column.height) / 2})`}>{column.tree}</g>
      </>
    ),
  };
  const blocks = [header(ctx, figures, t, w), middle];
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, t, w));
  return stack(blocks);
}

/** The login, isolated as outside text, between "@" and " · past year", cut to the width the wordmark leaves. */
function header(ctx: LayoutContext, figures: ProfileFigures, t: Texts, w: number): Layout {
  const mark = ctx.fit("label", t.wordmark);
  const before = ctx.fit("label", t.loginBefore);
  const after = ctx.fit("label", t.loginAfter);
  const login = ctx.fit("label", figures.login, w - mark.width - SPACE[4] - before.width - after.width);
  const parts: LinePart[] = [{ fitted: before }, { fitted: login, isolate: true }, { fitted: after }];
  const y = baseline("label");
  return {
    height: lineHeight("label"),
    tree: (
      <>
        <Line style="label" fitted={parts} y={y} />
        <Line style="label" fitted={mark} x={w} y={y} anchor="end" color="accent" />
      </>
    ),
  };
}

function hero(ctx: LayoutContext, t: Texts, w: number): Layout {
  const top = lineHeight("hero-figure") + SPACE[2];
  return {
    height: top + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", t.hero, w)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.heroCaption, w)}
          y={baseline("caption", top)}
          color="text.muted"
        />
      </>
    ),
  };
}

/** Places boxes of the given widths left to right, wrapping to a new row when one doesn't fit. */
function rows(widths: readonly number[], w: number, height: number, gap: number) {
  let x = 0;
  let y = 0;
  const at = widths.map((bw) => {
    if (x > 0 && x + bw > w) {
      x = 0;
      y += height + gap;
    }
    const place = { x, y };
    x += bw + gap;
    return place;
  });
  return { at, height: widths.length === 0 ? 0 : y + height };
}

function pills(ctx: LayoutContext, t: Texts, w: number): Layout {
  const height = lineHeight("caption") + PILL.padY * 2;
  const fitted = t.pills.map((p) => ctx.fit("caption", p.text, w - PILL.padX * 2));
  const widths = fitted.map((f) => f.width + PILL.padX * 2);
  const laid = rows(widths, w, height, PILL.gap);
  const trees = t.pills.map((pill, i) => (
    <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>
      <rect
        class={`fill-accent-soft${pill.outlined ? " stroke-play" : ""}`}
        width={widths[i]}
        height={height}
        rx={height / 2}
        stroke-width={pill.outlined ? 1 : undefined}
      />
      <Line
        style="caption"
        fitted={fitted[i] as Fitted}
        x={PILL.padX}
        y={baseline("caption", PILL.padY)}
        color="accent-ink"
      />
    </g>
  ));
  return { height: laid.height, tree: <>{trees}</> };
}

function bar(t: Texts, w: number): Layout {
  if (t.languages.length === 0) {
    return {
      height: BAR.height,
      tree: <rect class="fill-border-subtle" width={w} height={BAR.height} rx={BAR.height / 2} />,
    };
  }
  const room = w - BAR.gap * (t.languages.length - 1);
  let x = 0;
  const segments = t.languages.map((language) => {
    const sw = room * language.share;
    const segment = <rect class={`fill-${slug(language.color)}`} x={x} width={sw} height={BAR.height} />;
    x += sw + BAR.gap;
    return segment;
  });
  // The bar's ends are round: a clip the shape of the whole bar.
  return {
    height: BAR.height,
    tree: (
      <g clip-path="url(#language-bar)">
        <clipPath id="language-bar">
          <rect width={w} height={BAR.height} rx={BAR.height / 2} />
        </clipPath>
        {segments}
      </g>
    ),
  };
}

function legend(ctx: LayoutContext, t: Texts, w: number, columns: number, mode: CardMode): Layout {
  const cell = (w - LEGEND.colGap * (columns - 1)) / columns;
  const row = lineHeight("figure");
  const rowCount = Math.ceil(t.languages.length / columns);
  const trees = t.languages.map((language, i) => {
    const x = (i % columns) * (cell + LEGEND.colGap);
    const y = Math.floor(i / columns) * (row + LEGEND.rowGap);
    return (
      <g transform={`translate(${x} ${y})`}>
        {mark(language.logo, language.color, row, mode)}
        <Line
          style="figure"
          fitted={ctx.fit("figure", language.text, cell - LEGEND.mark - LEGEND.markGap)}
          x={LEGEND.mark + LEGEND.markGap}
          y={baseline("figure")}
        />
      </g>
    );
  });
  return { height: rowCount * row + (rowCount - 1) * LEGEND.rowGap, tree: <>{trees}</> };
}

/** A language's legend mark: its logo, or the three-dot mark for a language with none and Other. */
function mark(logo: LanguageLogo | undefined, color: ColorRole, row: number, mode: CardMode): Child {
  const box = `translate(0 ${(row - LEGEND.mark) / 2}) scale(${LEGEND.mark / 24})`;
  const dots = (
    <g class={`fill-${slug(color)}`} transform={box}>
      <circle cx={5} cy={12} r={2.5} />
      <circle cx={12} cy={12} r={2.5} />
      <circle cx={19} cy={12} r={2.5} />
    </g>
  );
  if (logo === undefined) return dots;
  if (logo.color === "own") {
    // A mode the logo doesn't show in draws the three-dot mark; on auto, whichever the reader's scheme shows.
    const drawn = ownColor(logo, color, row);
    if (logo.onLight && logo.onDark) return drawn;
    const shows = logo.onLight ? "light" : "dark";
    if (mode !== "auto") return mode === shows ? drawn : dots;
    return (
      <>
        <g class={`only-${shows}`}>{drawn}</g>
        <g class={`only-${shows === "light" ? "dark" : "light"}`}>{dots}</g>
      </>
    );
  }
  if (logo.color === "chart") {
    return (
      <g class={`fill-${slug(color)}`} transform={box}>
        <path d={logo.path} />
      </g>
    );
  }
  // Black or white only: the logo in those, and its chart color as a short bar under it, in the row's spare height.
  return (
    <>
      <g class="fill-mono-logo" transform={box}>
        <path d={logo.path} />
      </g>
      {underBar(color, row)}
    </>
  );
}

/** Whether a card in `mode` draws the logo: always, except a full-color one in a mode none of its colors shows in. */
function drawnIn(logo: LanguageLogo, mode: CardMode): boolean {
  if (logo.color !== "own" || mode === "auto") return true;
  return mode === "light" ? logo.onLight : logo.onDark;
}

/** A logo drawn in its own colors, with its chart color as a short bar under it. */
function ownColor(logo: OwnColorLogo, color: ColorRole, row: number): Child {
  const top = (row - LEGEND.mark) / 2;
  return (
    <>
      <g transform={`translate(0 ${top}) scale(${LEGEND.mark / logo.size})`}>{logo.art.map(logoNode)}</g>
      {underBar(color, row)}
    </>
  );
}

/** One element of a full-color logo, as the generator checked it. */
function logoNode(node: LogoNode): Child {
  const [name, attributes, children] = node;
  return jsx(name, { ...attributes, children: children.map(logoNode) });
}

/** A language's chart color as a short bar under its mark, in the row's spare height. */
function underBar(color: ColorRole, row: number): Child {
  return (
    <rect
      class={`fill-${slug(color)}`}
      y={(row + LEGEND.mark) / 2 + LEGEND.underGap}
      width={LEGEND.mark}
      height={LEGEND.under}
      rx={RADIUS.full}
    />
  );
}

function icon(id: string): Child {
  if (!Object.hasOwn(TROPHY_ICONS, id)) throw new Error(`no icon for the trophy "${id}"`);
  const shapes: readonly IconShape[] = TROPHY_ICONS[id] ?? [];
  return shapes.map((shape) =>
    "path" in shape ? (
      <path d={shape.path} />
    ) : "circle" in shape ? (
      <circle cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
    ) : (
      <rect x={shape.rect[0]} y={shape.rect[1]} width={shape.rect[2]} height={shape.rect[3]} rx={shape.rect[4]} />
    ),
  );
}

function trophyRow(ctx: LayoutContext, figures: ProfileFigures, w: number): Layout {
  const height = BADGE.box + BADGE.padY * 2;
  const fixed = BADGE.padLeft + BADGE.box + BADGE.gap + BADGE.padRight;
  const names = figures.trophies.map((trophy) => ctx.fit("caption", trophy.name, w - fixed));
  const widths = names.map((name) => fixed + name.width);
  const laid = rows(widths, w, height, BADGE.between);
  const inset = (BADGE.box - BADGE.icon) / 2;
  const trees = figures.trophies.map((trophy, i) => (
    <g transform={`translate(${laid.at[i]?.x ?? 0} ${laid.at[i]?.y ?? 0})`}>
      <rect
        class="stroke-border-subtle"
        fill="none"
        x={0.5}
        y={0.5}
        width={(widths[i] ?? 0) - 1}
        height={height - 1}
        rx={(height - 1) / 2}
        stroke-width={1}
      />
      <g transform={`translate(${BADGE.padLeft} ${BADGE.padY})`}>
        <rect
          class="stroke-play"
          fill="none"
          x={0.75}
          y={0.75}
          width={BADGE.box - 1.5}
          height={BADGE.box - 1.5}
          rx={RADIUS.sm}
          stroke-width={1.5}
        />
        <g
          class="stroke-play"
          fill="none"
          stroke-width={1.75}
          stroke-linecap="round"
          stroke-linejoin="round"
          transform={`translate(${inset} ${inset}) scale(${BADGE.icon / 24})`}
        >
          {icon(trophy.id)}
        </g>
      </g>
      <Line
        style="caption"
        fitted={names[i] as Fitted}
        x={BADGE.padLeft + BADGE.box + BADGE.gap}
        y={baseline("caption", (height - lineHeight("caption")) / 2)}
      />
    </g>
  ));
  return { height: laid.height, tree: <>{trees}</> };
}

function meta(ctx: LayoutContext, t: Texts, w: number): Layout {
  return {
    height: 1 + SPACE[3] + lineHeight("caption"),
    tree: (
      <>
        <rect class="fill-border-subtle" width={w} height={1} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.meta, w)}
          y={baseline("caption", 1 + SPACE[3])}
          color="text.muted"
        />
      </>
    ),
  };
}
