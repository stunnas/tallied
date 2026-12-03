import { describe, expect, test } from "bun:test";
import { addPrFlow, hourBin, prSizeBin, RESPONSE_HOUR_BINS, reviewOutcome, withoutEmpty } from "./pr-flow.ts";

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
    expect(RESPONSE_HOUR_BINS[0]).toBe(0);
    expect(RESPONSE_HOUR_BINS.map((low) => hourBin(at(0), at(low)))).toEqual(
      RESPONSE_HOUR_BINS.map((_, i) => String(i)),
    );
  });
});

describe("prSizeBin", () => {
  test("uses the commit size bins, and gives none for a PR with no changed lines", () => {
    expect([1, 9, 10, 5000, 5001].map(prSizeBin)).toEqual(["0", "0", "1", "4", "5"]);
    expect(prSizeBin(0)).toBeUndefined();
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

  test("leaves out what stays empty", () => {
    expect(addPrFlow({}, { prSizes: {}, reviewComments: 0 })).toEqual({});
    expect(withoutEmpty({ prsClosed: 0, prMergeHours: { "1": 0 }, reviewOutcomes: { approved: 2 } })).toEqual({
      reviewOutcomes: { approved: 2 },
    });
  });
});
