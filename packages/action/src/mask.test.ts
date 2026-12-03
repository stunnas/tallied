import { describe, expect, test } from "bun:test";
import type { Collected } from "@tallied/core";
import { maskAll, privateTerms } from "./mask.ts";

const collected: Collected = {
  generatedAt: "2026-12-02T06:00:00Z",
  timezone: "UTC",
  repos: [
    { id: "R_kgDOpublic", name: "octo-cat/site", private: false, groups: [] },
    {
      id: "R_kgDOsecret",
      databaseId: 734_000_201,
      name: "acme/billing",
      ownerId: "O_kgDOacme01",
      private: true,
      groups: [],
    },
    { id: "R_kgDOshort1", name: "ab/ui", private: true, groups: [] },
  ],
  days: [],
};

describe("privateTerms", () => {
  test("every private repo's name, owner, short name and IDs, longest first (ties in code-point order); public repos aren't masked", () => {
    expect(privateTerms(collected)).toEqual([
      "O_kgDOacme01",
      "R_kgDOsecret",
      "R_kgDOshort1",
      "acme/billing",
      "734000201",
      "billing",
      "ab/ui",
      "acme",
    ]);
  });

  test("terms under three characters aren't masked, since they'd hide ordinary log text", () => {
    expect(privateTerms(collected)).not.toContain("ab");
    expect(privateTerms(collected)).not.toContain("ui");
  });

  test("two repos under one owner give the owner once; a three-character term is masked", () => {
    const terms = privateTerms({
      ...collected,
      repos: [
        { id: "R_kgDOone001", name: "bob/app", private: true, groups: [] },
        { id: "R_kgDOtwo002", name: "bob/api", private: true, groups: [] },
      ],
    });
    expect(terms.filter((t) => t === "bob")).toEqual(["bob"]);
    expect(terms).toContain("app");
    expect(terms).toContain("api");
  });

  test("nothing collected, nothing to mask", () => {
    expect(privateTerms({ ...collected, repos: [] })).toEqual([]);
  });
});

describe("maskAll", () => {
  test("registers each term, in order", () => {
    const seen: string[] = [];
    maskAll(["acme/billing", "acme"], (t) => seen.push(t));
    expect(seen).toEqual(["acme/billing", "acme"]);
  });

  test("leaves out terms too short to mask, and registers each term once", () => {
    const seen: string[] = [];
    maskAll(["", "ab", "abc", "abc", "abcd"], (t) => seen.push(t));
    expect(seen).toEqual(["abc", "abcd"]);
  });
});
