import { describe, expect, test } from "bun:test";
import { DAYS_PER_QUERY, pastYearUtcDays, restrictedByDay } from "./elsewhere.ts";
import { fakeClient, fakeGithub, ME } from "./fake-github.ts";

/** Answers each aliased day with its index in the query, plus `add`. */
const answering =
  (add = 0) =>
  (variables: Record<string, unknown>) => {
    const user: Record<string, { restrictedContributionsCount: number }> = {};
    for (const key of Object.keys(variables).filter((k) => k.startsWith("f"))) {
      const i = Number(key.slice(1));
      user[`d${i}`] = { restrictedContributionsCount: i + add };
    }
    return { data: { user } };
  };

describe("pastYearUtcDays", () => {
  test("is the 365 UTC days up to now's, oldest first, whatever the time of day", () => {
    const days = pastYearUtcDays(new Date("2026-12-05T23:30:00-05:00"));
    expect(days).toHaveLength(365);
    expect(days.at(-1)).toBe("2026-12-06");
    expect(days[0]).toBe("2025-12-07");
  });
});

describe("restrictedByDay", () => {
  test("asks for each day by its UTC bounds, DAYS_PER_QUERY days to a query, and reads each alias", async () => {
    const github = fakeGithub({ graphql: { Elsewhere: answering() } });
    const days = pastYearUtcDays(new Date("2026-12-05T12:00:00Z")).slice(0, DAYS_PER_QUERY + 2);
    const counts = await restrictedByDay(fakeClient(github), "s1", ME.login, days);
    expect(github.requests.filter((r) => r.operation === "Elsewhere")).toHaveLength(2);
    expect(github.requests[0]?.variables).toMatchObject({
      login: ME.login,
      f0: `${days[0]}T00:00:00Z`,
      t0: `${days[0]}T23:59:59Z`,
    });
    expect(counts.get(days[1] ?? "")).toBe(1);
    expect(counts.get(days[DAYS_PER_QUERY + 1] ?? "")).toBe(1);
  });

  test("counts an odd or negative answer as 0, and stops on a missing day or user", async () => {
    const odd = fakeGithub({
      graphql: {
        Elsewhere: () => ({
          data: { user: { d0: { restrictedContributionsCount: -3 }, d1: { restrictedContributionsCount: 1.5 } } },
        }),
      },
    });
    expect([
      ...(await restrictedByDay(fakeClient(odd), "s1", ME.login, ["2026-01-01", "2026-01-02"])).values(),
    ]).toEqual([0, 0]);
    await expect(
      restrictedByDay(fakeClient(odd), "s1", ME.login, ["2026-01-01", "2026-01-02", "2026-01-03"]),
    ).rejects.toThrow("source s1: GitHub's contribution counts were malformed");
    const none = fakeGithub({ graphql: { Elsewhere: () => ({ data: { user: null } }) } });
    await expect(restrictedByDay(fakeClient(none), "s1", ME.login, ["2026-01-01"])).rejects.toThrow(
      "source s1: GitHub found no user for the contribution counts",
    );
  });

  test("stops, naming the source, on an error GitHub sends", async () => {
    const github = fakeGithub({ graphql: { Elsewhere: () => ({ data: null, errors: [{ type: "FORBIDDEN" }] }) } });
    await expect(restrictedByDay(fakeClient(github), "s2", ME.login, ["2026-01-01"])).rejects.toThrow(/^source s2: /);
  });
});
