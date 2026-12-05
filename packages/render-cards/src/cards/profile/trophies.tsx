/** @jsxImportSource @tallied/render-cards */
// The profile card's trophy row, drawn the same in every layout: up to three badges, each an icon in a `play` outline
// and the trophy's name, wrapping when the next doesn't fit. Badges are round-ended, the icon box's corners from
// RADIUS.

import { baseline, Line } from "../../card/components.tsx";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { RADIUS, SPACE } from "../../card/theme.ts";
import type { Child } from "../../jsx/render.ts";
import type { Fitted } from "../../text/measure.ts";
import { lineHeight, rows } from "../shared/blocks.tsx";
import { type IconShape, TROPHY_ICONS } from "../trophy-icons.ts";
import type { ProfileFigures } from "./texts.ts";

const BADGE = {
  box: SPACE[6],
  icon: SPACE[4],
  padY: SPACE[1],
  padLeft: SPACE[2],
  padRight: SPACE[3],
  gap: SPACE[3],
  between: SPACE[3],
};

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

/** Up to three badges, each an icon in a `play` outline and the trophy's name, wrapping when the next doesn't fit. */
export function trophyRow(ctx: LayoutContext, figures: ProfileFigures, w: number): Layout {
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
