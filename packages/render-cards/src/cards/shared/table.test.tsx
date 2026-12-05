import { describe, expect, test } from "bun:test";
import type { LayoutContext } from "../../card/render.tsx";
import { renderSvg } from "../../jsx/render.ts";
import { type TableLook, table } from "./table.tsx";

// Every character 10 px wide: a text fits `maxWidth` whole or is cut to fit, with "…".
const CTX: LayoutContext = {
  width: 200,
  fit: (_style, text, maxWidth = 1000) => {
    if (text.length * 10 <= maxWidth) return { text, cut: false, width: text.length * 10 };
    const keep = Math.max(0, Math.floor(maxWidth / 10) - 1);
    return { text: `${text.slice(0, keep)}…`, cut: true, width: (keep + 1) * 10 };
  },
};

const LOOK: TableLook = {
  labelStyle: "body",
  labelColor: "text.muted",
  valueStyle: "body",
  valueColor: "text.default",
  gap: 10,
};

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]);

describe("the table", () => {
  test("keeps values whole and cuts a long label to the room they leave", () => {
    // 200 wide: "12" and "34" (20 each) and two 10 px gaps leave 140 for the label: 14 characters.
    const lines = texts(
      renderSvg(table(CTX, [{ label: "a-very-long-repository-name", values: ["12", "34"] }], 200, LOOK).tree),
    );
    expect(lines).toEqual(["a-very-long-r…", "12", "34"]);
  });

  test("with labelsWhole, keeps labels and the narrower column whole, and cuts only the wider column", () => {
    // The widest label, "Lines", needs 50, so the values get 200 - 50 - 20 = 130; the narrower column ("52.3k", 50)
    // stays whole and the wider one gets the other 80.
    const rows = [
      { label: "Lines", values: ["64.1k", "52.3k"] as const },
      { label: "Top", values: ["Jupyter Notebook", "Go"] as const },
    ];
    const lines = texts(renderSvg(table(CTX, rows, 200, { ...LOOK, labelsWhole: true }).tree));
    expect(lines).toEqual(["Lines", "64.1k", "52.3k", "Top", "Jupyter…", "Go"]);
  });

  test("with labelsWhole and room for everything, nothing is cut", () => {
    const rows = [{ label: "Top", values: ["TypeScript", "Go"] as const }];
    expect(texts(renderSvg(table(CTX, rows, 300, { ...LOOK, labelsWhole: true }).tree))).toEqual([
      "Top",
      "TypeScript",
      "Go",
    ]);
  });

  test("headings sit over the two columns, and no rows draw nothing", () => {
    const rows = [{ label: "PRs", values: ["71", "17"] as const }];
    const lines = texts(renderSvg(table(CTX, rows, 200, { ...LOOK, headings: ["PUBLIC", "PRIVATE"] }).tree));
    expect(lines).toEqual(["PUBLIC", "PRIVATE", "PRs", "71", "17"]);
    expect(table(CTX, [], 200, LOOK)).toEqual({ height: 0, tree: null });
  });
});
