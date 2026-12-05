/** @jsxImportSource @tallied/render-cards */
// A ruled table of labelled rows, each a label at the left and two values in right-aligned columns at the right, as the
// Projects card lists its top repos (name, stars, releases) and the Split card compares public and private. Each value
// column is as wide as its widest entry (and its heading, when the table has headings), a long label is cut to the
// room the columns leave (unless `labelsWhole` keeps labels whole and narrows the wider value column instead), and every
// row has a hairline rule under it. Ledger passes its own row padding and band
// (shared/layouts.tsx's LEDGER_ROW) so a table matches its figure rows.

import { baseline, Line } from "../../card/components.tsx";
import type { CardText } from "../../card/fonts.ts";
import type { Layout, LayoutContext } from "../../card/render.tsx";
import { CARD, type ColorRole, SPACE, type TypeStyle } from "../../card/theme.ts";
import { lineHeight } from "./blocks.tsx";

export interface TableRow {
  readonly label: string;
  readonly values: readonly [string, string];
}

export interface TableLook {
  readonly labelStyle: TypeStyle;
  readonly labelColor: ColorRole;
  readonly valueStyle: TypeStyle;
  readonly valueColor: ColorRole;
  /** Between the label and the first column, and between the two columns. */
  readonly gap: number;
  /** Headings over the two value columns, in small capital mono, or none. */
  readonly headings?: readonly [string, string];
  /**
   * Whether labels stay whole, short fixed labels against values of any length: each value column then takes what its
   * widest entry needs, and when the two don't fit beside the widest label, only the wider is narrowed and its values
   * cut; only when even that column can't make room is a label cut, as a last resort. Otherwise (a list of names, say)
   * values stay whole and a long label is cut.
   */
  readonly labelsWhole?: boolean;
  /** The padding above and below each row's band, and the band's height. */
  readonly row?: { readonly padY: number; readonly band: number };
}

/** The texts table() fits. */
export function tableTexts(rows: readonly TableRow[], look: TableLook): CardText[] {
  return [
    ...(look.headings ?? []).map((text) => ({ style: "label-mono" as const, text })),
    ...rows.flatMap((r) => [
      { style: look.labelStyle, text: r.label },
      ...r.values.map((text) => ({ style: look.valueStyle, text })),
    ]),
  ];
}

/** `rows` across `w`; nothing when there are none. */
export function table(ctx: LayoutContext, rows: readonly TableRow[], w: number, look: TableLook): Layout {
  if (rows.length === 0) return { height: 0, tree: null };
  const row = look.row ?? { padY: SPACE[2], band: Math.max(lineHeight(look.labelStyle), lineHeight(look.valueStyle)) };
  const natural = (i: 0 | 1) =>
    Math.max(
      look.headings === undefined ? 0 : ctx.fit("label-mono", look.headings[i], w).width,
      ...rows.map((r) => ctx.fit(look.valueStyle, r.values[i], w).width),
    );
  const widths = [natural(0), natural(1)];
  if (look.labelsWhole === true) {
    const room = w - Math.max(...rows.map((r) => ctx.fit(look.labelStyle, r.label).width)) - look.gap * 2;
    const wider = (widths[0] ?? 0) >= (widths[1] ?? 0) ? 0 : 1;
    const other = widths[1 - wider] ?? 0;
    if ((widths[0] ?? 0) + (widths[1] ?? 0) > room) widths[wider] = Math.max(0, room - other);
  }
  const fitted = rows.map((r) => ({
    label: r.label,
    values: r.values.map((v, i) => ctx.fit(look.valueStyle, v, widths[i] ?? w)),
  }));
  const firstRight = w - (widths[1] ?? 0) - look.gap;
  const labelWidth = firstRight - (widths[0] ?? 0) - look.gap;
  const head = look.headings === undefined ? 0 : lineHeight("label-mono") + SPACE[1];
  const rowHeight = row.padY * 2 + row.band + CARD.borderWidth;
  const inBand = (style: TypeStyle) => baseline(style, row.padY + (row.band - lineHeight(style)) / 2);
  const rights = [firstRight, w];
  return {
    height: head + rows.length * rowHeight,
    tree: (
      <>
        {(look.headings ?? []).map((heading, i) => (
          <Line
            style="label-mono"
            fitted={ctx.fit("label-mono", heading, widths[i] ?? w)}
            x={rights[i] ?? w}
            anchor="end"
            y={baseline("label-mono")}
            color="text.muted"
          />
        ))}
        {fitted.map((r, i) => (
          <g transform={`translate(0 ${head + i * rowHeight})`}>
            <Line
              style={look.labelStyle}
              fitted={ctx.fit(look.labelStyle, r.label, labelWidth)}
              y={inBand(look.labelStyle)}
              color={look.labelColor}
            />
            {r.values.map((value, n) => (
              <Line
                style={look.valueStyle}
                fitted={value}
                x={rights[n] ?? w}
                anchor="end"
                y={inBand(look.valueStyle)}
                color={look.valueColor}
              />
            ))}
            <rect class="fill-border-subtle" y={rowHeight - CARD.borderWidth} width={w} height={CARD.borderWidth} />
          </g>
        ))}
      </>
    ),
  };
}
