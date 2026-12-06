/** @jsxImportSource @tallied/render-cards */
// The profile card's trophy row, drawn the same in every layout: up to three badges, each an icon in a `play` outline
// and the trophy's name, wrapping when the next doesn't fit. Badges are round-ended, the icon box's corners from
// RADIUS.

import { baseline, Line } from "../../card/components.tsx";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { RADIUS, SPACE } from "../../card/theme.ts";
import type { Fitted } from "../../text/measure.ts";
import { lineHeight, rows } from "../shared/blocks.tsx";
import { trophyBadge } from "../shared/trophy-badge.tsx";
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

/** Up to three badges, each an icon in a `play` outline and the trophy's name, wrapping when the next doesn't fit. */
export function trophyRow(ctx: LayoutContext, figures: ProfileFigures, w: number): Layout {
  const height = BADGE.box + BADGE.padY * 2;
  const fixed = BADGE.padLeft + BADGE.box + BADGE.gap + BADGE.padRight;
  const names = figures.trophies.map((trophy) => ctx.fit("caption", trophy.name, w - fixed));
  const widths = names.map((name) => fixed + name.width);
  const laid = rows(widths, w, height, BADGE.between);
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
        {trophyBadge({ id: trophy.id, box: BADGE.box, icon: BADGE.icon, radius: RADIUS.sm })}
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
