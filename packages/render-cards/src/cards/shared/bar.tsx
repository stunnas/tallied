/** @jsxImportSource @tallied/render-cards */
// A segmented bar, as the Languages bar and the Pull requests card's merged-and-closed bar draw it: one segment per
// part, each its share of the width and its own paint, a gap between them, and round ends from a clip the shape of the
// whole bar. With nothing to show it's an outline in the subtle border color, so an empty bar can't be taken for a
// full one in a preset where the border and a segment's color are close (High contrast). Sizes come from the space scale.

import type { Layout } from "../../card/render.tsx";
import { CARD, SPACE } from "../../card/theme.ts";

export const BAR = { height: SPACE[3], gap: SPACE[1] };

/**
 * A part of the bar: its share of the whole, from 0 to 1, the class suffix it's painted with (`accent`), and whether it's
 * drawn as an outline in that paint rather than filled with it, so it differs from its neighbours by shape too.
 */
export interface BarPart {
  readonly share: number;
  readonly paint: string;
  readonly outline?: boolean;
}

/** `parts` across `w`, clipped by a clip path named `id`, which must be unique in the card. */
export function segmentedBar(parts: readonly BarPart[], w: number, id: string): Layout {
  const shown = parts.filter((part) => part.share > 0);
  if (shown.length === 0) {
    const inset = CARD.borderWidth / 2;
    return {
      height: BAR.height,
      tree: (
        <rect
          class="stroke-border-subtle"
          fill="none"
          stroke-width={CARD.borderWidth}
          x={inset}
          y={inset}
          width={w - CARD.borderWidth}
          height={BAR.height - CARD.borderWidth}
          rx={(BAR.height - CARD.borderWidth) / 2}
        />
      ),
    };
  }
  const room = w - BAR.gap * (shown.length - 1);
  let x = 0;
  const segments = shown.map((part) => {
    const sw = room * part.share;
    const inset = CARD.borderWidth / 2;
    const segment =
      part.outline === true ? (
        <rect
          class={`stroke-${part.paint}`}
          fill="none"
          stroke-width={CARD.borderWidth}
          x={x + inset}
          y={inset}
          width={Math.max(0, sw - CARD.borderWidth)}
          height={BAR.height - CARD.borderWidth}
        />
      ) : (
        <rect class={`fill-${part.paint}`} x={x} width={sw} height={BAR.height} />
      );
    x += sw + BAR.gap;
    return segment;
  });
  return {
    height: BAR.height,
    tree: (
      <g clip-path={`url(#${id})`}>
        <clipPath id={id}>
          <rect width={w} height={BAR.height} rx={BAR.height / 2} />
        </clipPath>
        {segments}
      </g>
    ),
  };
}
