import { describe, expect, test } from "bun:test";
import { renderSvg } from "../../jsx/render.ts";
import { BAR, SEGMENT_LEAST, segmentedBar } from "./bar.tsx";

const widthsOf = (svg: string) =>
  [...svg.matchAll(/<rect class="fill-([a-z0-9-]+)" x="([0-9.]+)" width="([0-9.]+)"/g)].map((m) => ({
    paint: m[1],
    x: Number(m[2]),
    w: Number(m[3]),
  }));

describe("a segmented bar", () => {
  test("gives each tiny filled share the least width, takes the shortfall from the largest, and still fills the bar", () => {
    const w = 200;
    const parts = [
      { share: 0.98, paint: "chart-1" },
      { share: 0.01, paint: "chart-2" },
      { share: 0.01, paint: "chart-3" },
    ];
    const segments = widthsOf(renderSvg(segmentedBar(parts, w, "test-bar").tree));
    expect(segments.map((s) => s.paint)).toEqual(["chart-1", "chart-2", "chart-3"]);
    expect(segments.slice(1).map((s) => s.w)).toEqual([SEGMENT_LEAST, SEGMENT_LEAST]);
    // The widths and the gaps between them add up to the whole bar.
    const total = segments.reduce((sum, s) => sum + s.w, 0) + BAR.gap * (segments.length - 1);
    expect(total).toBeCloseTo(w, 3);
    const last = segments.at(-1);
    expect((last?.x ?? 0) + (last?.w ?? 0)).toBeCloseTo(w, 3);
  });

  test("leaves shares that are already wide enough as they are", () => {
    const segments = widthsOf(
      renderSvg(
        segmentedBar(
          [
            { share: 0.5, paint: "chart-1" },
            { share: 0.5, paint: "chart-2" },
          ],
          202,
          "test-bar",
        ).tree,
      ),
    );
    expect(segments.map((s) => s.w)).toEqual([100, 100]);
  });

  test("an outlined first segment is round at its start only, and at least half the bar's height and a stroke", () => {
    const svg = renderSvg(
      segmentedBar(
        [
          { share: 0.01, paint: "text-muted", outline: true },
          { share: 0.99, paint: "accent" },
        ],
        200,
        "test-bar",
      ).tree,
    );
    const d = /<path class="stroke-text-muted" fill="none" stroke-width="1" d="([^"]+)"/.exec(svg)?.[1] ?? "";
    // Inset half a stroke, a round start of radius 3.5, a square end at 4.5: 5 px in all.
    expect(d).toBe("M4 0.5H4.5V7.5H4A3.5 3.5 0 0 1 4 0.5Z");
    // The filled segment starts after it and the gap.
    expect(svg).toContain(`<rect class="fill-accent" x="${BAR.height / 2 + 1 + BAR.gap}"`);
  });

  test("an outlined segment between two others has no round end and is at least two strokes", () => {
    const svg = renderSvg(
      segmentedBar(
        [
          { share: 0.495, paint: "accent" },
          { share: 0.01, paint: "text-muted", outline: true },
          { share: 0.495, paint: "chart-2" },
        ],
        200,
        "test-bar",
      ).tree,
    );
    const d = /<path class="stroke-text-muted" fill="none" stroke-width="1" d="([^"]+)"/.exec(svg)?.[1] ?? "";
    expect(d).not.toContain("A");
    const [, x0, x1] = /^M([0-9.]+) 0.5H([0-9.]+)V7.5/.exec(d) ?? [];
    // Two strokes wide: its inner edges one stroke apart.
    expect(Number(x1) - Number(x0)).toBeCloseTo(1, 3);
  });
});
