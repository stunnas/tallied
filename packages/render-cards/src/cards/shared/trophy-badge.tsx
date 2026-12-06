/** @jsxImportSource @tallied/render-cards */
// A trophy's badge, drawn the same wherever a trophy appears (the profile card's trophy row and the trophy tile): its
// icon in a rounded outline, both in `play` once it's earned, and in the subtle border while it isn't yet, as the
// approved trophy set draws a trophy not yet earned.

import type { Child } from "../../jsx/render.ts";
import { ICON_GRID, type IconShape, TROPHY_ICONS } from "../trophy-icons.ts";

/** A trophy's icon as SVG shapes on ICON_GRID; a trophy with no icon throws. */
export function trophyIcon(id: string): Child {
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

/** The badge at (0, 0): a `box` px square outline with corners of `radius`, and the icon `icon` px wide in its middle. */
export function trophyBadge(props: {
  readonly id: string;
  readonly box: number;
  readonly icon: number;
  readonly radius: number;
  readonly earned?: boolean;
}): Child {
  const stroke = props.earned === false ? "stroke-border-subtle" : "stroke-play";
  const inset = (props.box - props.icon) / 2;
  const scale = props.icon / ICON_GRID;
  return (
    <>
      <rect
        class={stroke}
        fill="none"
        x={0.75}
        y={0.75}
        width={props.box - 1.5}
        height={props.box - 1.5}
        rx={props.radius}
        stroke-width={1.5}
      />
      <g
        class={stroke}
        fill="none"
        stroke-width={1.75}
        stroke-linecap="round"
        stroke-linejoin="round"
        transform={scale === 1 ? `translate(${inset} ${inset})` : `translate(${inset} ${inset}) scale(${scale})`}
      >
        {trophyIcon(props.id)}
      </g>
    </>
  );
}
