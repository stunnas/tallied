/** @jsxImportSource @tallied/render-cards */
// The profile card in the Signal layout, as approved in D3: a header with the login and the wordmark, the hero number
// (commits in the past year), pills for PRs merged, reviews and the current streak, the languages as a bar and a
// legend, an optional row of up to three trophies, and a dotted meta line. Narrow, it's one column; wide, the hero sits
// left of the pills, bar and legend, with the trophies and the meta line under both. With trophies shown, the streak
// pill drops its play-colored outline, so the badges are the card's one play color.
//
// It takes figures, not the data file: what each figure counts is core's job (cards/profile.ts there).
// Until language logos are added, every language's legend mark is the three-dot mark, which the design gives a
// language with no logo and Other.

import { baseline, Line } from "../card/components.tsx";
import type { CardSpec, CardWidth, LayoutContext } from "../card/render.tsx";
import type { CardMode } from "../card/theme.ts";
import { type ColorRole, type Preset, STYLES, slug, type TypeStyle } from "../card/theme.ts";
import type { Child } from "../jsx/render.ts";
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

export interface ProfileLook {
  readonly preset: Preset;
  readonly mode: CardMode;
  readonly width: CardWidth;
}

const GAP = 14;
const PILL = { padX: 10, padY: 3, gap: 6 };
const BAR = { height: 8, gap: 2 };
const BADGE = { box: 20, icon: 11, padLeft: 4, padRight: 10, gap: 6, between: 8 };
const LEGEND = { mark: 12, markGap: 6, colGap: 12, rowGap: 4 };
const WIDE_HERO = 260;
const WIDE_COLUMN_GAP = 28;
const CHART: readonly ColorRole[] = ["chart.1", "chart.2", "chart.3", "chart.4", "chart.5"];

const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
const lineHeight = (style: TypeStyle) => STYLES[style].lineHeight;

/** The texts the card can draw, so their fonts can be prepared before layout. */
function texts(figures: ProfileFigures) {
  const pills = pillTexts(figures);
  return {
    header: `@${figures.login} · past year`,
    wordmark: "tallied",
    hero: count(figures.commits),
    heroCaption: "commits in the past year",
    pills,
    legend: figures.languages.map((l) => `${l.name} ${Math.round(l.share * 100)}%`),
    trophies: figures.trophies.map((t) => t.name),
    meta: metaText(figures.repos),
  };
}

function pillTexts(figures: ProfileFigures): string[] {
  return [
    plural(figures.prsMerged, "PR merged", "PRs merged"),
    plural(figures.reviews, "review", "reviews"),
    `${count(figures.streak)}-day streak`,
  ];
}

function metaText(repos: ProfileFigures["repos"]): string {
  return repos.private === undefined
    ? `${plural(repos.public, "public repo", "public repos")} · private work counted, not named`
    : `${plural(repos.public + repos.private, "repo", "repos")} · ${count(repos.private)} private, counted not named`;
}

/** Everything the card says, in words, for its <desc> and alt text. */
function description(figures: ProfileFigures): string {
  const t = texts(figures);
  const languages = t.legend.length === 0 ? "no languages yet" : t.legend.join(", ");
  const trophies = t.trophies.length === 0 ? "" : ` Trophies: ${t.trophies.join(", ")}.`;
  return `@${figures.login}, past year: ${t.hero} commits, ${t.pills.join(", ")}. Languages: ${languages}.${trophies} ${t.meta}.`;
}

export function profileCard(figures: ProfileFigures, look: ProfileLook): CardSpec {
  const t = texts(figures);
  return {
    look,
    title: "Profile card",
    description: description(figures),
    texts: [
      { style: "label", text: t.header },
      { style: "label", text: t.wordmark },
      { style: "hero-figure", text: t.hero },
      { style: "caption", text: t.heroCaption },
      ...t.pills.map((text) => ({ style: "caption" as const, text })),
      ...t.legend.map((text) => ({ style: "figure" as const, text })),
      ...t.trophies.map((text) => ({ style: "caption" as const, text })),
      { style: "caption", text: t.meta },
    ],
    layout: (ctx) => (look.width === "wide" ? wide(ctx, figures) : narrow(ctx, figures)),
  };
}

/** A block of the card: its height, and its tree drawn from y = 0. */
interface Block {
  readonly height: number;
  readonly tree: Child;
}

function stack(blocks: readonly Block[], gap = GAP): Block {
  let y = 0;
  const trees: Child[] = [];
  for (const [i, block] of blocks.entries()) {
    if (i > 0) y += gap;
    trees.push(<g transform={`translate(0 ${y})`}>{block.tree}</g>);
    y += block.height;
  }
  return { height: y, tree: <>{trees}</> };
}

function narrow(ctx: LayoutContext, figures: ProfileFigures) {
  const w = ctx.width;
  const blocks = [header(ctx, figures, w), hero(ctx, figures), pills(ctx, figures, w), bar(figures, w)];
  if (figures.languages.length > 0) blocks.push(legend(ctx, figures, w, 2));
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, figures, w));
  return stack(blocks);
}

function wide(ctx: LayoutContext, figures: ProfileFigures) {
  const w = ctx.width;
  const right = w - WIDE_HERO - WIDE_COLUMN_GAP;
  const column = stack(
    [
      pills(ctx, figures, right),
      bar(figures, right),
      ...(figures.languages.length > 0 ? [legend(ctx, figures, right, 3)] : []),
    ],
    12,
  );
  const left = hero(ctx, figures);
  const height = Math.max(left.height, column.height);
  const middle: Block = {
    height,
    tree: (
      <>
        <g transform={`translate(0 ${(height - left.height) / 2})`}>{left.tree}</g>
        <g transform={`translate(${WIDE_HERO + WIDE_COLUMN_GAP} ${(height - column.height) / 2})`}>{column.tree}</g>
      </>
    ),
  };
  const blocks = [header(ctx, figures, w), middle];
  if (figures.trophies.length > 0) blocks.push(trophyRow(ctx, figures, w));
  blocks.push(meta(ctx, figures, w));
  return stack(blocks);
}

function header(ctx: LayoutContext, figures: ProfileFigures, w: number): Block {
  const t = texts(figures);
  const mark = ctx.fit("label", t.wordmark);
  const login = ctx.fit("label", t.header, w - mark.width - 12);
  const y = baseline("label");
  return {
    height: lineHeight("label"),
    tree: (
      <>
        <Line style="label" fitted={login} y={y} />
        <Line style="label" fitted={mark} x={w} y={y} anchor="end" color="accent" />
      </>
    ),
  };
}

function hero(ctx: LayoutContext, figures: ProfileFigures): Block {
  const t = texts(figures);
  const top = lineHeight("hero-figure") + 4;
  return {
    height: top + lineHeight("caption"),
    tree: (
      <>
        <Line style="hero-figure" fitted={ctx.fit("hero-figure", t.hero)} y={baseline("hero-figure")} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", t.heroCaption)}
          y={baseline("caption", top)}
          color="text.muted"
        />
      </>
    ),
  };
}

function pills(ctx: LayoutContext, figures: ProfileFigures, w: number): Block {
  const height = lineHeight("caption") + PILL.padY * 2;
  const outlined = figures.trophies.length === 0;
  let x = 0;
  let y = 0;
  const trees: Child[] = [];
  for (const [i, text] of pillTexts(figures).entries()) {
    const fitted = ctx.fit("caption", text, w - PILL.padX * 2);
    const pw = fitted.width + PILL.padX * 2;
    if (x > 0 && x + pw > w) {
      x = 0;
      y += height + PILL.gap;
    }
    const streak = i === 2 && outlined;
    trees.push(
      <g transform={`translate(${x} ${y})`}>
        <rect
          class={`fill-accent-soft${streak ? " stroke-play" : ""}`}
          width={pw}
          height={height}
          rx={height / 2}
          stroke-width={streak ? 1 : undefined}
        />
        <Line style="caption" fitted={fitted} x={PILL.padX} y={baseline("caption", PILL.padY)} color="accent-ink" />
      </g>,
    );
    x += pw + PILL.gap;
  }
  return { height: y + height, tree: <>{trees}</> };
}

function bar(figures: ProfileFigures, w: number): Block {
  const shown = figures.languages.filter((l) => l.share > 0);
  const room = w - BAR.gap * Math.max(shown.length - 1, 0);
  let x = 0;
  const segments = shown.map((language, i) => {
    const sw = room * language.share;
    const segment = (
      <rect
        class={`fill-${slug(CHART[Math.min(i, CHART.length - 1)] ?? "chart.5")}`}
        x={x}
        width={sw}
        height={BAR.height}
      />
    );
    x += sw + BAR.gap;
    return segment;
  });
  // The bar's ends are round: a clip the shape of the whole bar.
  return {
    height: BAR.height,
    tree:
      shown.length === 0 ? (
        <rect class="fill-border-subtle" width={w} height={BAR.height} rx={BAR.height / 2} />
      ) : (
        <g clip-path="url(#language-bar)">
          <clipPath id="language-bar">
            <rect width={w} height={BAR.height} rx={BAR.height / 2} />
          </clipPath>
          {segments}
        </g>
      ),
  };
}

function legend(ctx: LayoutContext, figures: ProfileFigures, w: number, columns: number): Block {
  const t = texts(figures);
  const cell = (w - LEGEND.colGap * (columns - 1)) / columns;
  const row = lineHeight("figure");
  const rows = Math.ceil(t.legend.length / columns);
  const trees = t.legend.map((text, i) => {
    const x = (i % columns) * (cell + LEGEND.colGap);
    const y = Math.floor(i / columns) * (row + LEGEND.rowGap);
    const color = CHART[Math.min(i, CHART.length - 1)] ?? "chart.5";
    const markY = (row - LEGEND.mark) / 2;
    return (
      <g transform={`translate(${x} ${y})`}>
        <g class={`fill-${slug(color)}`} transform={`translate(0 ${markY}) scale(${LEGEND.mark / 24})`}>
          <circle cx={5} cy={12} r={2.5} />
          <circle cx={12} cy={12} r={2.5} />
          <circle cx={19} cy={12} r={2.5} />
        </g>
        <Line
          style="figure"
          fitted={ctx.fit("figure", text, cell - LEGEND.mark - LEGEND.markGap)}
          x={LEGEND.mark + LEGEND.markGap}
          y={baseline("figure")}
        />
      </g>
    );
  });
  return { height: rows * row + (rows - 1) * LEGEND.rowGap, tree: <>{trees}</> };
}

function icon(shapes: readonly IconShape[]): Child {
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

function trophyRow(ctx: LayoutContext, figures: ProfileFigures, w: number): Block {
  const height = BADGE.box + 6;
  let x = 0;
  let y = 0;
  const trees: Child[] = [];
  for (const trophy of figures.trophies) {
    const fixed = BADGE.padLeft + BADGE.box + BADGE.gap + BADGE.padRight;
    const name = ctx.fit("caption", trophy.name, w - fixed);
    const bw = fixed + name.width;
    if (x > 0 && x + bw > w) {
      x = 0;
      y += height + BADGE.between;
    }
    const inset = (BADGE.box - BADGE.icon) / 2;
    trees.push(
      <g transform={`translate(${x} ${y})`}>
        <rect
          class="stroke-border-subtle"
          fill="none"
          x={0.5}
          y={0.5}
          width={bw - 1}
          height={height - 1}
          rx={height / 2}
          stroke-width={1}
        />
        <g transform={`translate(${BADGE.padLeft} 3)`}>
          <rect
            class="stroke-play"
            fill="none"
            x={0.75}
            y={0.75}
            width={BADGE.box - 1.5}
            height={BADGE.box - 1.5}
            rx={5}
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
            {icon(TROPHY_ICONS[trophy.id] ?? [])}
          </g>
        </g>
        <Line
          style="caption"
          fitted={name}
          x={BADGE.padLeft + BADGE.box + BADGE.gap}
          y={baseline("caption", 3 + (BADGE.box - lineHeight("caption")) / 2)}
        />
      </g>,
    );
    x += bw + BADGE.between;
  }
  return { height: y + height, tree: <>{trees}</> };
}

function meta(ctx: LayoutContext, figures: ProfileFigures, w: number): Block {
  const pad = 8;
  return {
    height: 1 + pad + lineHeight("caption"),
    tree: (
      <>
        <rect class="fill-border-subtle" width={w} height={1} />
        <Line
          style="caption"
          fitted={ctx.fit("caption", metaText(figures.repos), w)}
          y={baseline("caption", 1 + pad)}
          color="text.muted"
        />
      </>
    ),
  };
}
