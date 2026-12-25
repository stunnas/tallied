import { describe, expect, test } from "bun:test";
import { Value } from "typebox/value";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import type { AnonymousShowLevel } from "../schema/config.ts";
import { DataFileSchema } from "../schema/data-file.ts";
import { readDataFile } from "../schema/read-data-file.ts";
import { planExposure } from "./exposure.ts";
import { publish } from "./publish.ts";
import { collected, config, day, EXPOSE, ID, REPOS, repo } from "./publish-test-data.ts";

const D = "2026-03-02";
const D2 = "2026-03-03";
// AcmeScript stands for a client-named file extension: it isn't on Linguist's list.
const DAYS = [
  day(D, ID.pub, 1),
  day(D, ID.named, 2),
  day(D, ID.anon, 4),
  day(D, ID.p1, 10),
  day(D, ID.p2, 20, "AcmeScript"),
  day(D, ID.p3, 40),
  day(D, ID.listed, 100),
  day(D2, ID.p1, 5),
];

const cfg = config(EXPOSE);
const file = publish(collected(REPOS, DAYS), cfg);
const dayRow = (date: string, group: string | null) => file.days.find((r) => r.date === date && r.group === group);

describe("planExposure", () => {
  test("public and named repos appear by name, an anonymous row by its stored number, and the rest get no row", () => {
    const exposure = planExposure(collected(REPOS, DAYS), {
      anonymousRows: cfg.private.anonymousRows,
      namedRepos: cfg.named.repos,
    });
    expect([...exposure.shown.entries()]).toEqual([
      [ID.pub, { key: "r1", kind: "public", name: "octo-cat/site" }],
      [ID.named, { key: "r2", kind: "named", name: "octo-cat/named-app" }],
      [ID.anon, { key: "r3", kind: "anonymous", name: "Private project 1" }],
    ]);
    expect([...exposure.anonymousShow.entries()]).toEqual([[ID.anon, "everything"]]);
  });

  test("a label keeps its stored number: a row listed before it that wasn't collected leaves a gap", () => {
    const anonymousRows = [
      { id: "R_kgDOgone00", number: 1, show: "everything" as const },
      { id: ID.anon, number: 7, show: "everything" as const },
    ];
    const exposure = planExposure(collected(REPOS, DAYS), { anonymousRows, namedRepos: [] });
    expect(exposure.shown.get(ID.anon)?.name).toBe("Private project 7");
    expect([...exposure.shown.values()].map((r) => r.name)).not.toContain("Private project 1");
  });

  test("a public or named repo listed as an anonymous row keeps its own row", () => {
    const anonymousRows = [
      { id: ID.pub, number: 1, show: "counts" as const },
      { id: ID.named, number: 2, show: "counts" as const },
    ];
    const exposure = planExposure(collected(REPOS, DAYS), { anonymousRows, namedRepos: [ID.named] });
    expect(exposure.shown.get(ID.pub)?.kind).toBe("public");
    expect(exposure.shown.get(ID.named)?.kind).toBe("named");
    expect(exposure.anonymousShow.size).toBe(0);
  });
});

describe("publish counts private work in full", () => {
  test("all-groups rows hold every repo's commits, PRs, reviews, issues and lines, with or without a row", () => {
    expect(dayRow(D, null)).toMatchObject({
      commits: 177,
      prsOpened: 177,
      prsMerged: 177,
      reviews: 177,
      issuesOpened: 177,
      linesAdded: 1770,
      linesRemoved: 177,
    });
  });

  test("each group's rows hold every repo in it", () => {
    expect(dayRow(D, "Studio")?.commits).toBe(1 + 2 + 4 + 10);
    expect(dayRow(D, "Client")?.commits).toBe(10 + 20);
    expect(dayRow(D, "Personal")?.commits).toBe(40 + 100);
    expect(dayRow(D2, "Client")?.linesAdded).toBe(50);
  });

  test("a single private repo with no row is published as its group's figure, by design", () => {
    expect(dayRow(D2, null)?.commits).toBe(5);
    expect(dayRow(D2, "Studio")?.commits).toBe(5);
    expect(dayRow(D2, "Personal")).toBeUndefined();
  });

  test("languages keep Linguist names; a name off the list is published as Other", () => {
    expect(dayRow(D, null)?.languages).toEqual([
      { name: "TypeScript", added: 1570, removed: 157 },
      { name: OTHER_LANGUAGE, added: 200, removed: 20 },
    ]);
    expect(dayRow(D, "Client")?.languages.map((l) => l.name)).toEqual([OTHER_LANGUAGE, "TypeScript"]);
  });

  test("a language name must match Linguist's exactly", () => {
    const days = [day(D, ID.p1, 1, "Rust"), day(D, ID.p2, 1, "rust")];
    const row = publish(collected(REPOS, days), cfg).days.find((r) => r.group === null);
    // Names are exact: "rust" isn't Linguist's "Rust", so it's Other.
    expect(row?.languages.map((l) => l.name).sort()).toEqual([OTHER_LANGUAGE, "Rust"]);
  });

  test("shown repos get their own daily rows; repos with no row don't", () => {
    expect(file.repoDays.filter((r) => r.date === D).map((r) => [r.repo, r.commits, r.linesAdded])).toEqual([
      ["r1", 1, 10],
      ["r2", 2, 20],
      ["r3", 4, 40],
    ]);
  });

  test("the result is a valid data file with no month table and no detail settings", () => {
    expect(Value.Check(DataFileSchema, file)).toBe(true);
    expect(file).not.toHaveProperty("months");
    expect(file.settings).not.toHaveProperty("privateDetail");
    expect(file.settings.anonymousRows).toEqual([{ id: ID.anon, number: 1, show: "everything" }]);
    expect(file.settings.retiredNumbers).toEqual([]);
  });

  test("the settings carry the retired numbers, so the next run holds the config to them", () => {
    const retired = config({ private: { ...EXPOSE.private, retiredNumbers: [2, 5] } });
    expect(publish(collected(REPOS, DAYS), retired).settings.retiredNumbers).toEqual([2, 5]);
  });
});

describe("publish and what an anonymous row's own figures show", () => {
  const withShow = (show: AnonymousShowLevel) =>
    publish(
      collected(REPOS, DAYS),
      config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show }] } }),
    );

  test.each<AnonymousShowLevel>(["lines", "everything"])("%s: its own rows have lines", (show) => {
    const row = withShow(show).repoDays.find((r) => r.repo === "r3");
    expect(row).toMatchObject({ commits: 4, linesAdded: 40, linesRemoved: 4 });
  });

  test.each<AnonymousShowLevel>(["counts", "lines", "everything"])(
    "%s: the file passes every check the data-file reader makes",
    (show) => {
      expect(readDataFile(JSON.stringify(withShow(show)))).toMatchObject({ ok: true });
    },
  );

  test("the anonymous key carries the configured repo's figures, not another repo's", () => {
    const out = withShow("everything");
    const key = out.repos.find((r) => r.name === "Private project 1")?.key;
    const rows = out.repoDays.filter((r) => r.repo === key);
    const collectedRows = DAYS.filter((d) => d.repo === ID.anon);
    expect(rows.map((r) => [r.date, r.commits, r.linesAdded])).toEqual(
      collectedRows.map((d) => [d.date, d.commits, d.linesAdded]),
    );
  });

  test("everything: its own rows have their languages; lines: they don't", () => {
    const everything = withShow("everything").repoDays.find((r) => r.repo === "r3");
    const lines = withShow("lines").repoDays.find((r) => r.repo === "r3");
    const collectedRow = DAYS.find((d) => d.repo === ID.anon && d.date === D);
    expect(everything?.languages).toEqual([...(collectedRow?.languages ?? [])]);
    expect(lines).not.toHaveProperty("languages");
    expect(lines).toMatchObject({ importedAdded: 0, importedRemoved: 0 });
  });

  test("a public or named repo's own rows show lines, imported lines and languages", () => {
    const shown = withShow("counts").repoDays.filter((r) => r.repo !== "r3");
    expect(shown.length).toBeGreaterThan(0);
    for (const row of shown) {
      expect(Object.keys(row)).toEqual(
        expect.arrayContaining(["linesAdded", "linesRemoved", "importedAdded", "importedRemoved", "languages"]),
      );
    }
  });

  test("imported lines are published apart, in the totals and a shown repo's row, in no language", () => {
    const imported = { ...day(D2, ID.pub, 1), importedAdded: 6000, importedRemoved: 7 };
    const out = publish(collected(REPOS, [imported]), config(EXPOSE));
    expect(out.days.find((r) => r.group === null)).toMatchObject({ importedAdded: 6000, importedRemoved: 7 });
    const key = out.repos.find((r) => r.kind === "public")?.key;
    expect(out.repoDays.find((r) => r.repo === key)).toMatchObject({ importedAdded: 6000, importedRemoved: 7 });
    const lines = imported.languages.map((l) => ({ ...l }));
    expect(out.repoDays.find((r) => r.repo === key)?.languages).toEqual(lines);
  });

  test("a language off Linguist's list in a shown repo's own row is published as Other", () => {
    const out = publish(
      collected(REPOS, [day(D, ID.anon, 4, "AcmeScript")]),
      config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show: "everything" }] } }),
    );
    const key = out.repos.find((r) => r.name === "Private project 1")?.key;
    expect(out.repoDays.find((r) => r.repo === key)?.languages).toEqual([{ name: "Other", added: 40, removed: 4 }]);
  });

  test("counts: its own rows have no lines fields or commit or PR sizes, but their hours, types, sessions and PR flow", () => {
    const row = withShow("counts").repoDays.find((r) => r.repo === "r3");
    expect(row).toEqual({
      date: D,
      repo: "r3",
      commits: 4,
      prsOpened: 4,
      prsMerged: 4,
      reviews: 4,
      issuesOpened: 4,
      commitHours: { "9": 4 },
      commitTypes: { feat: 4 },
      subjectLengths: [0, 0, 4, 0, 0],
      sessions: 1,
      sessionMinutes: 30,
      sessionLengths: [0, 1, 0, 0],
      prMergeHours: { "0": 4 },
      reviewOutcomes: { approved: 4 },
    });
  });

  test.each<AnonymousShowLevel>(["counts", "lines", "everything"])(
    "%s: the repo still counts in full in every total",
    (show) => {
      expect(withShow(show).days).toEqual(file.days);
    },
  );

  test("a row shown with every count zero isn't published", () => {
    const zero = { ...day(D2, ID.anon, 0), linesAdded: 3 };
    const out = publish(
      collected(REPOS, [zero]),
      config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show: "counts" }] } }),
    );
    expect(out.repoDays).toEqual([]);
    expect(out.days.find((r) => r.group === null)?.linesAdded).toBe(3);
  });
});

describe("publish and the private-repo count", () => {
  test("off by default: no count", () => {
    expect(file).not.toHaveProperty("privateRepos");
  });

  test("showCount publishes how many private repos were counted, rows or not", () => {
    const out = publish(collected(REPOS, DAYS), config({ ...EXPOSE, private: { ...EXPOSE.private, showCount: true } }));
    expect(out.privateRepos).toBe(7);
    expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
  });
});

describe("publish with little or nothing to publish", () => {
  test("no repos and no days give an empty, valid data file", () => {
    const out = publish(collected([], []), cfg);
    expect(out.days).toEqual([]);
    expect(out.repoDays).toEqual([]);
    expect(Value.Check(DataFileSchema, out)).toBe(true);
  });

  test("public repos only: every figure shows, and the file is valid", () => {
    const repos = [repo(ID.pub, "octo-cat/site", false, ["Studio"])];
    const out = publish(collected(repos, [day(D, ID.pub, 3)]), config());
    expect(out.days.find((r) => r.group === null)?.commits).toBe(3);
    expect(Value.Check(DataFileSchema, out)).toBe(true);
  });

  test("a day for a repo that wasn't collected is refused rather than counted", () => {
    expect(() => publish(collected(REPOS, [day(D, "R_kgDOnotseen", 1)]), cfg)).toThrow(
      /names a repo that wasn't collected/,
    );
  });
});

describe("the time zone", () => {
  test("says whether tallied.yml sets it, which the UTC default doesn't", () => {
    const c = collected(REPOS, DAYS);
    expect(file.timezoneSet).toBe(false);
    expect(publish({ ...c, timezone: "Asia/Tokyo" }, config({ ...EXPOSE, timezone: "Asia/Tokyo" })).timezoneSet).toBe(
      true,
    );
    // Set to UTC on purpose is still set.
    expect(publish(c, config({ ...EXPOSE, timezone: "UTC" })).timezoneSet).toBe(true);
  });
});

describe("commit style and sessions", () => {
  test("a daily row adds up its repos' hours, types and sizes, and joins their commits into sessions", () => {
    // Every repo's commits start at 09:00, 10 minutes apart: delta's 100 run to 09:00 + 990 minutes, so all of them
    // are one session.
    const all = dayRow(D, null);
    expect(all?.commits).toBe(177);
    expect(all?.commitHours).toEqual({ "9": 177 });
    expect(all?.commitTypes).toEqual({ feat: 177 });
    expect(all?.commitSizes).toEqual([0, 177, 0, 0, 0, 0]);
    expect(all).toMatchObject({ sessions: 1, sessionMinutes: 990, sessionLengths: [0, 0, 0, 1] });
    expect(all?.subjectLengths).toEqual([0, 0, 177, 0, 0]);
    // Client is acme/alpha (10 commits) and acme/beta (20): one session of 190 minutes.
    expect(dayRow(D, "Client")).toMatchObject({
      commits: 30,
      sessions: 1,
      sessionMinutes: 190,
      sessionLengths: [0, 0, 0, 1],
    });
  });

  test("a session across midnight and across repos belongs to its first day, in the group and the repo rows", () => {
    const late = { ...day(D, ID.pub, 1), commitTimes: [Date.parse(`${D}T23:30:00Z`)] };
    const early = { ...day(D2, ID.named, 1), commitTimes: [Date.parse(`${D2}T00:30:00Z`)] };
    const out = publish(collected(REPOS, [late, early]), cfg);
    const row = (date: string, group: string | null) => out.days.find((r) => r.date === date && r.group === group);
    expect(row(D, "Studio")).toMatchObject({ sessions: 1, sessionMinutes: 60, sessionLengths: [0, 0, 1, 0] });
    expect(row(D2, "Studio")).toMatchObject({
      commits: 1,
      sessions: 0,
      sessionMinutes: 0,
      sessionLengths: [0, 0, 0, 0],
    });
    // Each repo's own rows see only its own commits: a lone commit each.
    expect(out.repoDays.map((r) => [r.date, r.repo, r.sessions, r.sessionMinutes, r.sessionLengths])).toEqual([
      [D, "r1", 1, 0, [1, 0, 0, 0]],
      [D2, "r2", 1, 0, [1, 0, 0, 0]],
    ]);
    // What's published reads back, the day with no session of its own included.
    expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
  });

  test("adds up hours from repos that worked at different hours", () => {
    const morning = { ...day(D, ID.pub, 1), subjectLengths: [1, 0, 0, 0, 0] };
    const afternoon = {
      ...day(D, ID.named, 2),
      subjectLengths: [0, 0, 0, 2, 0],
      commitHours: { "14": 2 },
      commitTimes: [Date.parse(`${D}T14:00:00Z`), Date.parse(`${D}T14:10:00Z`)],
    };
    const out = publish(collected(REPOS, [morning, afternoon]), cfg);
    const row = (group: string | null) => out.days.find((r) => r.group === group);
    expect(row(null)?.commitHours).toEqual({ "9": 1, "14": 2 });
    expect(row("Studio")?.commitHours).toEqual({ "9": 1, "14": 2 });
    // 09:00 and 14:00 are five hours apart: two sessions, of 0 and 10 minutes.
    expect(row("Studio")).toMatchObject({ sessions: 2, sessionMinutes: 10, sessionLengths: [2, 0, 0, 0] });
    // Each bin is added up on its own.
    expect(row("Studio")?.subjectLengths).toEqual([1, 0, 0, 2, 0]);
  });

  test("a group with no activity that day still gets no row, though sizes are always there", () => {
    const out = publish(collected(REPOS, [day(D, ID.pub, 1)]), cfg);
    expect(out.days.map((r) => r.group)).toEqual([null, "Studio"]);
  });

  test("lines: its own rows have commit sizes; counts: none", () => {
    const atLevel = (show: AnonymousShowLevel) =>
      publish(
        collected(REPOS, DAYS),
        config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show }] } }),
      ).repoDays.find((r) => r.repo === "r3");
    expect(atLevel("lines")?.commitSizes).toEqual([0, 4, 0, 0, 0, 0]);
    expect(atLevel("counts")).not.toHaveProperty("commitSizes");
  });
});

describe("PR flow and review figures", () => {
  // Every shared test day's PRs merged within the hour and its reviews were approvals; these add sizes, a closed PR,
  // review comments and response times, and first-review times on the public repo and the anonymous one.
  const withPrs = [
    {
      ...day(D, ID.pub, 1),
      prSizes: [0, 1, 0, 0, 0, 0],
      reviewComments: 2,
      prsClosed: 1,
      prFirstReviewHours: { "1": 1 },
      reviewResponseHours: { "2": 1 },
    },
    { ...day(D, ID.anon, 4), prSizes: [0, 0, 0, 0, 0, 2], prFirstReviewHours: { "3": 1 } },
    { ...day(D, ID.named, 2), prFirstReviewHours: { "5": 1 } },
  ];
  const optedIn = config({ ...EXPOSE, firstReviewTimes: true });

  test("adds them up across a group's repos, and leaves out what a row has none of", () => {
    const out = publish(collected(REPOS, withPrs), cfg);
    const studio = out.days.find((r) => r.group === "Studio");
    expect(studio).toMatchObject({
      prsClosed: 1,
      prMergeHours: { "0": 7 },
      prSizes: [0, 1, 0, 0, 0, 2],
      reviewOutcomes: { approved: 7 },
      reviewComments: 2,
      reviewResponseHours: { "2": 1 },
    });
    // The named repo's row had no PR figures beyond the shared ones.
    expect(out.repoDays.find((r) => r.repo === "r2")).not.toHaveProperty("prsClosed");
    expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
  });

  test("leaves out first-review times, a collaborator's timing, unless firstReviewTimes is on", () => {
    const out = publish(collected(REPOS, withPrs), cfg);
    expect(out.settings.firstReviewTimes).toBe(false);
    expect([...out.days, ...out.repoDays].some((r) => "prFirstReviewHours" in r)).toBe(false);
  });

  test("with firstReviewTimes on, puts them in group rows and public repos' rows, never a private repo's own", () => {
    const out = publish(collected(REPOS, withPrs), optedIn);
    expect(out.settings.firstReviewTimes).toBe(true);
    expect(out.days.find((r) => r.group === "Studio")?.prFirstReviewHours).toEqual({ "1": 1, "3": 1, "5": 1 });
    expect(out.repoDays.find((r) => r.repo === "r1")?.prFirstReviewHours).toEqual({ "1": 1 });
    // Neither the anonymous repo's row nor the named private repo's row has them.
    expect(out.repoDays.find((r) => r.repo === "r2")).not.toHaveProperty("prFirstReviewHours");
    expect(out.repoDays.find((r) => r.repo === "r3")).not.toHaveProperty("prFirstReviewHours");
    expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
  });

  test.each<AnonymousShowLevel>(["counts", "lines", "everything"])(
    "%s: an anonymous row keeps its PR timings and outcomes, PR sizes only from lines, and the file reads back",
    (show) => {
      const out = publish(
        collected(REPOS, withPrs),
        config({ ...EXPOSE, firstReviewTimes: true, private: { anonymousRows: [{ id: ID.anon, number: 1, show }] } }),
      );
      const row = out.repoDays.find((r) => r.repo === "r3");
      expect(row).toMatchObject({ prMergeHours: { "0": 4 }, reviewOutcomes: { approved: 4 } });
      expect(row?.prSizes).toEqual(show === "counts" ? undefined : [0, 0, 0, 0, 0, 2]);
      expect(row).not.toHaveProperty("prFirstReviewHours");
      expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
    },
  );
});

describe("reach, releases and test lines", () => {
  // Each repo has its own stars, forks and creation time, so a mix-up shows: the public and named repos' come out, and
  // no unnamed private repo's figures or creation day appear anywhere in the file.
  const reached = REPOS.map((r, i) => ({
    ...r,
    stars: 101 + i * 1000,
    forks: 202 + i * 1000,
    createdAt: `2025-06-${String(10 + i).padStart(2, "0")}T23:30:00Z`,
  }));
  const tested = [
    { ...day(D, ID.pub, 1), releases: 1, testLines: 3 },
    { ...day(D, ID.anon, 4), releases: 2, testLines: 8 },
  ];

  test("gives public and named repos their stars, forks and creation day, and the file the followers", () => {
    const out = publish({ ...collected(reached, tested), followers: 42, timezone: "Asia/Tokyo" }, cfg);
    // The public repo is REPOS[0]: 23:30 UTC on 10 June is 11 June in Tokyo.
    expect(out.repos.find((r) => r.key === "r1")).toEqual({
      key: "r1",
      kind: "public",
      name: "octo-cat/site",
      id: ID.pub,
      stars: 101,
      forks: 202,
      created: "2025-06-11",
    });
    // A named private repo's entry never carries its ID: tallied.yml lists it, and the file needn't repeat it.
    expect(out.repos.find((r) => r.key === "r2")).not.toHaveProperty("id");
    expect(out.repos.find((r) => r.key === "r2")).toMatchObject({
      kind: "named",
      stars: 1101,
      forks: 1202,
      created: "2025-06-12",
    });
    const text = JSON.stringify(out);
    for (const [i, r] of reached.entries()) {
      if (i < 2) continue;
      for (const value of [
        String(r.stars),
        String(r.forks),
        `2025-06-${String(11 + i).padStart(2, "0")}`,
        r.createdAt,
      ]) {
        expect(text).not.toContain(value);
      }
    }
    expect(out.repos.find((r) => r.key === "r3")).toEqual({ key: "r3", kind: "anonymous", name: "Private project 1" });
    expect(out.followers).toBe(42);
    expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
  });

  test("gives a creation day in a zone behind UTC, and none for a time that won't parse", () => {
    // 03:30 UTC on 10 June is still 9 June in Los Angeles.
    const early = REPOS.map((r) => ({ ...r, createdAt: "2025-06-10T03:30:00Z" }));
    const la = publish({ ...collected(early, tested), timezone: "America/Los_Angeles" }, cfg);
    expect(la.repos.find((r) => r.key === "r1")).toMatchObject({ created: "2025-06-09" });
    const bad = REPOS.map((r) => ({ ...r, stars: 1, createdAt: "not a time" }));
    expect(publish(collected(bad, tested), cfg).repos.find((r) => r.key === "r1")).not.toHaveProperty("created");
  });

  test("leaves out followers and a repo's reach when the source didn't give them", () => {
    const out = publish(collected(REPOS, tested), cfg);
    expect(out).not.toHaveProperty("followers");
    expect(out.repos.find((r) => r.key === "r1")).toEqual({
      key: "r1",
      kind: "public",
      name: "octo-cat/site",
      id: ID.pub,
    });
  });

  test("adds up releases and test lines in group rows, and leaves them out of a row with none", () => {
    const out = publish(collected(REPOS, tested), cfg);
    expect(out.days.find((r) => r.group === "Studio")).toMatchObject({ releases: 3, testLines: 11 });
    expect(out.days.find((r) => r.group === null)).toMatchObject({ releases: 3, testLines: 11 });
    expect(out.repoDays.find((r) => r.repo === "r1")).toMatchObject({ releases: 1, testLines: 3 });
    // Client is acme's repos: acme/beta (Client only) had a day with neither.
    const withClient = publish(collected(REPOS, [...tested, day(D, ID.p2, 20)]), cfg);
    const client = withClient.days.find((r) => r.group === "Client");
    expect(client).toMatchObject({ commits: 20 });
    expect(client).not.toHaveProperty("releases");
    expect(client).not.toHaveProperty("testLines");
    const quiet = publish(collected(REPOS, [day(D, ID.pub, 1)]), cfg);
    expect(quiet.days[0]).not.toHaveProperty("releases");
    expect(quiet.days[0]).not.toHaveProperty("testLines");
  });

  test.each<AnonymousShowLevel>(["counts", "lines", "everything"])(
    "%s: an anonymous row keeps its releases, and test lines only from lines",
    (show) => {
      const out = publish(
        collected(REPOS, tested),
        config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, number: 1, show }] } }),
      );
      const row = out.repoDays.find((r) => r.repo === "r3");
      expect(row?.releases).toBe(2);
      expect(row?.testLines).toEqual(show === "counts" ? undefined : 8);
      expect(readDataFile(JSON.stringify(out)).ok).toBe(true);
    },
  );
});

describe("contributions elsewhere", () => {
  const elsewhere = [
    { date: "2026-11-03", contributions: 2 },
    { date: "2026-11-01", contributions: 4 },
    { date: "2026-11-03", contributions: 1 },
    { date: "2026-11-02", contributions: 0 },
  ];

  test("are published once approved: one entry a day with any, oldest first, and the file reads back", () => {
    const file = publish({ ...collected([], []), elsewhere }, config());
    expect(file.settings.contributionsElsewhere).toBe(true);
    expect(file.elsewhere).toEqual([
      { date: "2026-11-01", contributions: 4 },
      { date: "2026-11-03", contributions: 3 },
    ]);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });

  test("aren't published while narrowed off, or when the sources read none", () => {
    expect(
      "elsewhere" in publish({ ...collected([], []), elsewhere }, { ...config(), contributionsElsewhere: false }),
    ).toBe(false);
    expect("elsewhere" in publish(collected([], []), config())).toBe(false);
  });

  test("the reader refuses them out of order, or with their setting off", () => {
    const file = publish({ ...collected([], []), elsewhere }, config());
    const reversed = { ...file, elsewhere: [...(file.elsewhere ?? [])].reverse() };
    expect(readDataFile(JSON.stringify(reversed)).ok).toBe(false);
    const off = { ...file, settings: { ...file.settings, contributionsElsewhere: false } };
    expect(readDataFile(JSON.stringify(off)).ok).toBe(false);
  });

  test("the reader refuses a day with no contributions, which the file never holds", () => {
    const file = { ...publish(collected([], []), config()), elsewhere: [{ date: "2026-11-01", contributions: 0 }] };
    expect(readDataFile(JSON.stringify(file)).ok).toBe(false);
  });
});
