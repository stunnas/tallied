import { describe, expect, test } from "bun:test";
import {
  addPrFlow,
  addPrFlowInto,
  DURATION_HOUR_BIN_TEXT,
  DURATION_HOUR_BINS,
  hourBin,
  type MutablePrFlow,
  prSizes,
  reviewOutcome,
} from "./pr-flow.ts";

const at = (hours: number) => new Date(Date.parse("2026-03-02T00:00:00Z") + hours * 3_600_000).toISOString();

describe("hourBin", () => {
  test.each([
    [0, "0"],
    [0.99, "0"],
    [1, "1"],
    [3.99, "1"],
    [4, "2"],
    [24, "3"],
    [72, "4"],
    [168, "5"],
    [719, "5"],
    [720, "6"],
    [10_000, "6"],
  ])("puts %p hours in bin %p", (hours, bin) => {
    expect(hourBin(at(0), at(hours))).toBe(bin);
  });

  test("puts a time before the start in the first bin, and gives undefined for a time that won't parse", () => {
    expect(hourBin(at(5), at(1))).toBe("0");
    expect(hourBin("not a time", at(1))).toBeUndefined();
  });

  test("has one bin per lower bound, the first at 0", () => {
    expect(DURATION_HOUR_BINS[0]).toBe(0);
    expect(DURATION_HOUR_BINS.map((low) => hourBin(at(0), at(low)))).toEqual(
      DURATION_HOUR_BINS.map((_, i) => String(i)),
    );
  });
});

describe("prSizes", () => {
  test("puts one PR in the commit size bin for its lines, and gives nothing for a PR with no changed lines", () => {
    expect([1, 10, 5000, 5001].map((lines) => prSizes(lines).prSizes)).toEqual([
      [1, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 1],
    ]);
    expect(prSizes(0)).toEqual({});
  });
});

describe("DURATION_HOUR_BIN_TEXT", () => {
  test("names each bin from its bounds", () => {
    expect(DURATION_HOUR_BIN_TEXT).toBe(
      "under 1 hour, 1 hour to 4 hours, 4 hours to 1 day, 1 day to 3 days, 3 days to 7 days, 7 days to 30 days, 30 days or more",
    );
  });
});

describe("reviewOutcome", () => {
  test("names each of GitHub's review states", () => {
    expect((["APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED"] as const).map(reviewOutcome)).toEqual([
      "approved",
      "changesRequested",
      "commented",
      "dismissed",
    ]);
  });
});

describe("addPrFlow", () => {
  test("adds counts and records key by key, and keeps what only one side has", () => {
    expect(
      addPrFlow(
        { prsClosed: 1, prMergeHours: { "0": 1, "2": 1 }, reviewOutcomes: { approved: 1 } },
        { prMergeHours: { "2": 2, "6": 1 }, reviewOutcomes: { commented: 1 }, reviewComments: 3 },
      ),
    ).toEqual({
      prsClosed: 1,
      prMergeHours: { "0": 1, "2": 3, "6": 1 },
      reviewOutcomes: { approved: 1, commented: 1 },
      reviewComments: 3,
    });
  });

  test("adds PR sizes bin by bin, and leaves out what stays empty", () => {
    expect(addPrFlow({ prSizes: [1, 0, 0, 0, 0, 0] }, { prSizes: [1, 2, 0, 0, 0, 0] }).prSizes).toEqual([
      2, 2, 0, 0, 0, 0,
    ]);
    expect(addPrFlow({}, { prSizes: [0, 0, 0, 0, 0, 0], reviewComments: 0, prMergeHours: { "1": 0 } })).toEqual({});
  });
});

describe("addPrFlowInto", () => {
  test("adds into a row in place, and removes a field that comes out empty", () => {
    const row: MutablePrFlow & { date: string } = { date: "2026-03-02", prsClosed: 1, prMergeHours: { "1": 0 } };
    addPrFlowInto(row, { reviewComments: 2 });
    expect(row).toEqual({ date: "2026-03-02", prsClosed: 1, reviewComments: 2 });
    addPrFlowInto(row, {});
    expect(row).toEqual({ date: "2026-03-02", prsClosed: 1, reviewComments: 2 });
  });
});
