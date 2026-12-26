import { describe, expect, test } from "bun:test";
import { type ResolvedConfig, resolveConfig } from "../schema/config.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { numberReuseIssues } from "./numbers.ts";
import type { ApprovedSettings } from "./widening.ts";

const A = "R_kgDOAaaaaa";
const B = "R_kgDOBbbbbb";

function config(
  rows: readonly { id: string; number: number }[],
  retiredNumbers: readonly number[] = [],
): ResolvedConfig {
  return resolveConfig({
    schemaVersion: SCHEMA_VERSION,
    sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
    private: { anonymousRows: [...rows], retiredNumbers: [...retiredNumbers] },
  });
}

function approved(rows: readonly { id: string; number: number }[], retiredNumbers: readonly number[] = []) {
  return {
    sources: [],
    groups: [],
    anonymousRows: rows.map((row) => ({ ...row, show: "everything" as const })),
    privateGroups: [],
    retiredNumbers: [...retiredNumbers],
    namedRepos: [],
    namedOwners: [],
    showCount: false,
    firstReviewTimes: false,
    splitCard: false,
    contributionsElsewhere: false,
  } satisfies ApprovedSettings;
}

describe("numberReuseIssues", () => {
  test("nothing approved yet: nothing to hold the config to", () => {
    expect(numberReuseIssues(config([{ id: A, number: 1 }]), undefined)).toEqual([]);
  });

  test("a row kept on its number, a removed row's number retired, and a new number: all fine", () => {
    const was = approved([
      { id: A, number: 1 },
      { id: B, number: 2 },
    ]);
    expect(numberReuseIssues(config([{ id: A, number: 1 }], [2]), was)).toEqual([]);
    expect(numberReuseIssues(config([{ id: B, number: 3 }], [1, 2]), was)).toEqual([]);
  });

  test("a removed row whose number isn't retired", () => {
    const issues = numberReuseIssues(config([]), approved([{ id: A, number: 4 }]));
    expect(issues).toEqual([
      {
        path: "/private/retiredNumbers",
        message: "is missing 4: an earlier publish showed that row, so once it's removed its number goes here",
      },
    ]);
  });

  test("a published number moved to another repo, which would read as the first repo's figures", () => {
    const issues = numberReuseIssues(config([{ id: B, number: 1 }]), approved([{ id: A, number: 1 }]));
    expect(issues).toEqual([
      {
        path: "/private/anonymousRows/0/number",
        message: "is 1, another repo's row in an earlier publish: give this row a new number and retire 1",
      },
    ]);
  });

  test("doing what the messages say clears them in one go, as when a forged file took a row's number", () => {
    const forged = approved([{ id: B, number: 1 }], [7]);
    const issues = numberReuseIssues(config([{ id: A, number: 1 }]), forged);
    expect(issues.map((issue) => issue.message)).toEqual([
      "is missing 7, which an earlier publish retired; a retired number stays on the list",
      "is 1, another repo's row in an earlier publish: give this row a new number and retire 1",
    ]);
    expect(numberReuseIssues(config([{ id: A, number: 2 }], [1, 7]), forged)).toEqual([]);
  });

  test("a repo given a new number leaves its old one to retire", () => {
    const issues = numberReuseIssues(config([{ id: A, number: 2 }]), approved([{ id: A, number: 1 }]));
    expect(issues.map((issue) => issue.path)).toEqual(["/private/retiredNumbers"]);
    expect(numberReuseIssues(config([{ id: A, number: 2 }], [1]), approved([{ id: A, number: 1 }]))).toEqual([]);
  });

  test("a retired number taken off the list, however the file was edited", () => {
    const issues = numberReuseIssues(config([], [1]), approved([], [1, 5]));
    expect(issues).toEqual([
      {
        path: "/private/retiredNumbers",
        message: "is missing 5, which an earlier publish retired; a retired number stays on the list",
      },
    ]);
  });

  test("its messages name places and numbers, never a repo's node ID", () => {
    const issues = numberReuseIssues(
      config([{ id: B, number: 1 }]),
      approved([
        { id: A, number: 1 },
        { id: B, number: 2 },
      ]),
    );
    expect(issues).toHaveLength(2);
    for (const issue of issues) expect(`${issue.path} ${issue.message}`).not.toMatch(/R_kgDO/);
  });
});
