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
});
