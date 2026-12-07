import { describe, expect, test } from "bun:test";
import { below, compact, percent, shares, upTo, WEEKDAYS } from "./words.ts";

describe("compact counts", () => {
  test.each([
    [0, "0"],
    [999, "999"],
    [1000, "1k"],
    [84_200, "84.2k"],
    [999_949, "999.9k"],
    [999_960, "1M"],
    [1_250_000, "1.3M"],
  ])("%d is %s", (n, short) => {
    expect(compact(n)).toBe(short);
  });
});

describe("percents", () => {
  test.each([
    [0, "0%"],
    [0.004, "<1%"],
    [0.005, "1%"],
    [0.456, "46%"],
    [1, "100%"],
  ])("%d is %s", (share, text) => {
    expect(percent(share)).toBe(text);
  });
});

describe("ranges, shares and weekdays", () => {
  test("a median time is the upper end of its range, or the start of the last range with a plus", () => {
    expect(
      [
        { fromHours: 0, toHours: 1 },
        { fromHours: 4, toHours: 24 },
        { fromHours: 24, toHours: 72 },
        { fromHours: 168, toHours: 720 },
        { fromHours: 720, toHours: undefined },
        undefined,
      ].map(upTo),
    ).toEqual(["< 1 h", "< 24 h", "< 3 d", "< 30 d", "30 d+", "—"]);
  });
  test("a range shows as its upper end, the last as its start with a plus, none as a dash", () => {
    expect(below({ from: 10, to: 49 })).toBe("< 50");
    expect(below({ from: 1000, to: 5000 })).toBe("< 5,001");
    expect(below({ from: 5001, to: undefined })).toBe("5,001+");
    expect(below(undefined)).toBe("—");
  });
  test("the shares add up to 100: the private share is what's left of the rounded public one", () => {
    // 5 public and 3 private would round to 63% and 38%.
    expect(shares(5, 3)).toEqual(["63%", "37%"]);
    expect(shares(796, 488)).toEqual(["62%", "38%"]);
    expect(shares(10, 0)).toEqual(["100%", "0%"]);
    expect(shares(0, 10)).toEqual(["0%", "100%"]);
    // A side with some commits that rounds to none still shows it has some.
    expect(shares(1000, 1)).toEqual(["100%", "<1%"]);
    expect(shares(0, 0)).toEqual(["—", "—"]);
  });

  test("weekdays start on Monday, as core counts them", () => {
    expect(WEEKDAYS[0]).toBe("Monday");
    expect(WEEKDAYS[6]).toBe("Sunday");
  });
});
