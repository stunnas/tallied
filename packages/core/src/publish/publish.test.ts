import { describe, expect, test } from "bun:test";
import type { GroupDayRow } from "../schema/data-file.ts";
import { readDataFile } from "../schema/read-data-file.ts";
import { planExposure } from "./exposure.ts";
import { publish } from "./publish.ts";
import { collected, config, day, EXPOSE, ID, REPOS, repo } from "./publish-test-data.ts";

const D = "2026-03-02";

/** Every repo active on one day with a different count, so each figure shows exactly which repos fed it. */
const ONE_DAY = [
  day(D, ID.pub, 1),
  day(D, ID.named, 2),
  day(D, ID.anon, 4),
  day(D, ID.h1, 10),
  day(D, ID.h2, 20),
  day(D, ID.h3, 40),
  day(D, ID.h4, 100),
  day(D, ID.h5, 200),
  day(D, ID.h6, 400),
];

function row(rows: readonly GroupDayRow[], group: string | null): GroupDayRow | undefined {
  return rows.find((r) => r.group === group);
}

describe("planExposure", () => {
  test("shows public, named and anonymous repos, and splits hidden ones into kept and held-back blocks", () => {
    const plan = planExposure(collected(REPOS, []), {
      namedRepos: [ID.named],
      anonymousRows: [{ id: ID.anon, show: "everything" }],
    });
    expect([...plan.shown.values()]).toEqual([
      { key: "r1", kind: "public", name: "octo-cat/site" },
      { key: "r2", kind: "named", name: "octo-cat/named-app" },
      { key: "r3", kind: "anonymous", name: "Private project 1" },
    ]);
    expect([...plan.kept].sort()).toEqual([ID.h1, ID.h2, ID.h3].sort());
    expect([...plan.heldBack].sort()).toEqual([ID.h4, ID.h5, ID.h6].sort());
  });

  test("a block of exactly 3 is kept and a block of 2 is held back", () => {
    const repos = [
      repo("R_a1", "x/a1", true, ["G"]),
      repo("R_a2", "x/a2", true, ["G"]),
      repo("R_a3", "x/a3", true, ["G"]),
      repo("R_b1", "x/b1", true, ["H"]),
      repo("R_b2", "x/b2", true, ["H"]),
    ];
    const plan = planExposure(collected(repos, []), { namedRepos: [], anonymousRows: [] });
    expect(plan.kept.size).toBe(3);
    expect([...plan.heldBack].sort()).toEqual(["R_b1", "R_b2"]);
  });

  test("a hidden repo in no named group still forms a block with others like it", () => {
    const repos = [repo("R_1", "x/1", true, []), repo("R_2", "x/2", true, []), repo("R_3", "x/3", true, [])];
    expect(planExposure(collected(repos, []), { namedRepos: [], anonymousRows: [] }).kept.size).toBe(3);
  });

  test("with no hidden repos nothing is kept or held back", () => {
    const plan = planExposure(collected([repo("R_p", "x/p", false, ["G"])], []), { namedRepos: [], anonymousRows: [] });
    expect(plan.kept.size + plan.heldBack.size).toBe(0);
  });
});

describe("publish at the default counts level", () => {
  const file = publish(collected(REPOS, ONE_DAY), config(EXPOSE));

  test("all-groups daily commits include every repo, held-back ones too", () => {
    expect(row(file.days, null)?.commits).toBe(777);
  });

  test("all-groups daily PRs, reviews and issues include shown and kept repos only", () => {
    expect(row(file.days, null)?.prsOpened).toBe(1 + 2 + 4 + 10 + 20 + 40);
  });

  test("group rows include their shown repos and kept blocks, never held-back ones", () => {
    expect(row(file.days, "Studio")?.commits).toBe(1 + 2 + 4 + 10 + 20 + 40);
    expect(row(file.days, "Client")?.commits).toBe(10 + 20 + 40);
    expect(row(file.days, "Personal")).toBeUndefined();
  });

  test("subtracting overlapping groups isolates nothing smaller than a kept block", () => {
    const studioHidden = (row(file.days, "Studio")?.commits ?? 0) - 1 - 2 - 4;
    expect(studioHidden - (row(file.days, "Client")?.commits ?? 0)).toBe(0);
  });

  test("daily lines and languages come from shown repos only", () => {
    expect(row(file.days, null)?.linesAdded).toBe(10 * (1 + 2 + 4));
    expect(row(file.days, "Client")?.linesAdded).toBe(0);
  });

  test("all-groups monthly lines include kept blocks; no group gets monthly rows", () => {
    expect(file.months).toEqual([
      {
        month: "2026-03",
        group: null,
        linesAdded: 10 * 77,
        linesRemoved: 77,
        languages: [{ name: "TypeScript", added: 770, removed: 77 }],
      },
    ]);
  });

  test("shown repos get their own daily rows", () => {
    expect(file.repoDays.map((r) => [r.repo, r.commits])).toEqual([
      ["r1", 1],
      ["r2", 2],
      ["r3", 4],
    ]);
  });

  test("no private-repo count without showCount", () => {
    expect(file.privateRepos).toBeUndefined();
    expect(file.settings.showCount).toBe(false);
  });

  test("the result is a valid data file", () => {
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });
});

describe("publish at other levels", () => {
  test("monthly adds each group's monthly lines, with its kept blocks", () => {
    const file = publish(
      collected(REPOS, ONE_DAY),
      config({ ...EXPOSE, private: { ...EXPOSE.private, detail: "monthly" } }),
    );
    expect(file.months.map((m) => [m.group, m.linesAdded])).toEqual([
      [null, 770],
      ["Studio", 770],
      ["Client", 700],
    ]);
    expect(row(file.days, "Client")?.linesAdded).toBe(0);
  });

  test("daily adds kept blocks' lines to daily rows", () => {
    const file = publish(
      collected(REPOS, ONE_DAY),
      config({ ...EXPOSE, private: { ...EXPOSE.private, detail: "daily" } }),
    );
    expect(row(file.days, null)?.linesAdded).toBe(770);
    expect(row(file.days, "Client")?.linesAdded).toBe(700);
  });

  test("a group can be stricter than the global level", () => {
    const base = config({ ...EXPOSE, private: { ...EXPOSE.private, detail: "daily" } });
    const groups = base.groups.map((g) => (g.label === "Client" ? { ...g, privateDetail: "counts" as const } : g));
    const file = publish(collected(REPOS, ONE_DAY), { ...base, groups });
    expect(row(file.days, "Client")?.linesAdded).toBe(0);
    expect(row(file.days, "Studio")?.linesAdded).toBe(770);
  });
});

describe("publish folds rare private languages into Other", () => {
  test("a language fewer than 3 kept repos used is Other; one 3 used keeps its name", () => {
    const days = [
      day(D, ID.h1, 1, "Rust"),
      day(D, ID.h2, 1, "Rust"),
      day(D, ID.h3, 1, "Rust"),
      day("2026-03-03", ID.h1, 2, "Haskell"),
    ];
    const file = publish(collected(REPOS, days), config(EXPOSE));
    expect(file.months[0]?.languages).toEqual([
      { name: "Rust", added: 30, removed: 3 },
      { name: "Other", added: 20, removed: 2 },
    ]);
  });

  // The figure check can't see language folding (swapping two repos in a block never changes which languages fold),
  // so this boundary test is the only guard on the fold's threshold.
  test("a language exactly 2 kept repos used is still Other", () => {
    const days = [day(D, ID.h1, 1, "Rust"), day(D, ID.h2, 1, "Rust"), day(D, ID.h3, 1, "Go")];
    const file = publish(collected(REPOS, days), config(EXPOSE));
    expect(file.months[0]?.languages).toEqual([{ name: "Other", added: 30, removed: 3 }]);
  });

  test("a shown repo's language keeps its name even when no hidden repo uses it", () => {
    const file = publish(collected(REPOS, [day(D, ID.pub, 1, "Elixir")]), config(EXPOSE));
    expect(file.months[0]?.languages).toEqual([{ name: "Elixir", added: 10, removed: 1 }]);
  });

  test("a real language called Other merges with the folded lines", () => {
    const days = [day(D, ID.pub, 1, "Other"), day(D, ID.h1, 2, "Haskell")];
    const file = publish(collected(REPOS, days), config(EXPOSE));
    expect(file.months[0]?.languages).toEqual([{ name: "Other", added: 30, removed: 3 }]);
  });
});

describe("publish and the private-repo count", () => {
  test("showCount publishes how many private repos were counted", () => {
    const file = publish(
      collected(REPOS, ONE_DAY),
      config({ ...EXPOSE, private: { ...EXPOSE.private, showCount: true } }),
    );
    expect(file.privateRepos).toBe(8);
    expect(file.settings.showCount).toBe(true);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });
});

describe("publish leaves out days with nothing to show", () => {
  test("a day with only held-back activity has an all-groups commit row and nothing else", () => {
    const file = publish(collected(REPOS, [day(D, ID.h4, 3)]), config(EXPOSE));
    expect(file.days).toEqual([
      {
        date: D,
        group: null,
        commits: 3,
        prsOpened: 0,
        prsMerged: 0,
        reviews: 0,
        issuesOpened: 0,
        linesAdded: 0,
        linesRemoved: 0,
        languages: [],
      },
    ]);
    expect(file.repoDays).toEqual([]);
    expect(file.months).toEqual([]);
  });
});

describe("publish and what an anonymous row shows", () => {
  const ANON_DAYS = [day(D, ID.pub, 1, "Go"), day(D, ID.anon, 4, "Swift")];
  const at = (show: string) =>
    publish(collected(REPOS, ANON_DAYS), config({ ...EXPOSE, private: { anonymousRows: [{ id: ID.anon, show }] } }));

  test("everything: its lines count and its languages keep their names", () => {
    const file = at("everything");
    expect(file.repoDays.find((r) => r.repo === "r3")?.linesAdded).toBe(40);
    expect(
      row(file.days, "Studio")
        ?.languages.map((l) => l.name)
        .sort(),
    ).toEqual(["Go", "Swift"]);
  });

  test("lines: its lines count, but its languages are listed as Other everywhere", () => {
    const file = at("lines");
    expect(file.repoDays.find((r) => r.repo === "r3")?.linesAdded).toBe(40);
    expect(row(file.days, "Studio")?.linesAdded).toBe(50);
    expect(
      row(file.days, "Studio")
        ?.languages.map((l) => l.name)
        .sort(),
    ).toEqual(["Go", "Other"]);
    expect(file.months[0]?.languages.map((l) => l.name).sort()).toEqual(["Go", "Other"]);
  });

  test("counts: its lines appear nowhere, but its counts still do", () => {
    const file = at("counts");
    const own = file.repoDays.find((r) => r.repo === "r3");
    expect([own?.commits, own?.linesAdded, own?.linesRemoved]).toEqual([4, 0, 0]);
    expect(row(file.days, "Studio")?.linesAdded).toBe(10);
    expect(row(file.days, "Studio")?.commits).toBe(5);
    expect(file.months[0]?.linesAdded).toBe(10);
    expect(JSON.stringify(file)).not.toContain("Swift");
  });

  test("a listed ID that wasn't collected, or is listed twice, leaves no gap in the numbering", () => {
    const file = publish(
      collected(REPOS, ANON_DAYS),
      config({
        ...EXPOSE,
        private: {
          anonymousRows: [
            { id: "R_kgDOgone", show: "counts" },
            { id: ID.anon, show: "everything" },
            { id: ID.anon, show: "everything" },
          ],
        },
      }),
    );
    expect(file.repos.filter((r) => r.kind === "anonymous").map((r) => r.name)).toEqual(["Private project 1"]);
  });

  test("a public repo listed as an anonymous row is still a public repo, with all its figures", () => {
    const file = publish(
      collected(REPOS, ANON_DAYS),
      config({
        ...EXPOSE,
        private: {
          anonymousRows: [
            { id: ID.pub, show: "counts" },
            { id: ID.anon, show: "everything" },
          ],
        },
      }),
    );
    const own = file.repoDays.find((r) => r.repo === "r1");
    expect([own?.linesAdded, file.repos[0]?.kind]).toEqual([10, "public"]);
    // The real anonymous row is numbered 1: the skipped public ID leaves no gap that would show it was listed.
    expect(file.repos.filter((r) => r.kind === "anonymous").map((r) => r.name)).toEqual(["Private project 1"]);
    expect(
      row(file.days, "Studio")
        ?.languages.map((l) => l.name)
        .sort(),
    ).toEqual(["Go", "Swift"]);
  });

  test("the data file records each row's level", () => {
    expect(at("lines").settings.anonymousRows).toEqual([{ id: ID.anon, show: "lines" }]);
  });
});

describe("publish with little or nothing to publish", () => {
  test("no repos and no days give an empty, valid data file", () => {
    const file = publish(collected([], []), config());
    expect([file.repos, file.days, file.repoDays, file.months]).toEqual([[], [], [], []]);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });

  test("public repos only: every figure shows, and the file is valid", () => {
    const repos = [repo("R_kgDOonly1", "octo-cat/one", false, ["Studio"])];
    const file = publish(collected(repos, [day(D, "R_kgDOonly1", 3)]), config());
    expect([row(file.days, null)?.commits, row(file.days, "Studio")?.linesAdded]).toEqual([3, 30]);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });

  test("a day for a repo that wasn't collected is refused rather than counted as hidden work", () => {
    expect(() => publish(collected(REPOS, [day(D, "R_kgDOunknown", 1)]), config(EXPOSE))).toThrow(
      "names a repo that wasn't collected",
    );
  });

  test("a day where only one repo of a kept block is active still publishes, as that block's figure", () => {
    const file = publish(collected(REPOS, [day(D, ID.h2, 5)]), config(EXPOSE));
    expect([
      row(file.days, null)?.prsOpened,
      row(file.days, "Client")?.commits,
      row(file.days, "Studio")?.commits,
    ]).toEqual([5, 5, 5]);
  });
});
