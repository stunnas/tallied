import { describe, expect, test } from "bun:test";
import { type DataFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config, EXPOSE, ID, REPOS, smallYear } from "@tallied/core/test-data";
import { editDraft, openDraft } from "./settings-draft.ts";
import { changedIn, profileOutlines, rowChanged, SAME, strangers, visibilityLine } from "./settings-strangers.ts";

/** A published file with a named private repo, an anonymous row and the count on. */
const exposed = (): DataFile =>
  publish({ ...smallYear(), repos: REPOS }, config({ ...EXPOSE, private: { ...EXPOSE.private, showCount: true } }));

const FILE = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
countReposYouDontOwn: false
exclude: [docs/**]
`;

const draft = () => {
  const opened = openDraft(FILE);
  if (!opened.ok) throw new Error("The test file should open.");
  return opened.draft;
};

const textOf = (value: unknown) => JSON.stringify(value);

describe("strangers, signed out", () => {
  test("lists only what tallied.json answers, with no After, no marks and no node ID", () => {
    const file = exposed();
    const seen = strangers(file, undefined);
    expect(seen.marks).toEqual([]);
    expect(seen.rows.every((row) => row.after === undefined && row.marks.length === 0)).toBe(true);
    // tallied.yml's own settings aren't published, so they aren't listed.
    const whats = seen.rows.map((row) => row.what);
    expect(whats).not.toContain("Work in repos you don't own");
    expect(whats.some((what) => what.startsWith("Lines in "))).toBe(false);
    expect(whats).not.toContain("Lines in shared commits");
    expect(whats).toContain("Private project 1");
    const count = seen.rows.find((row) => row.what === "How many private repos");
    expect(count?.now).toBe(String(file.privateRepos));
    for (const id of Object.values(ID)) expect(textOf(seen)).not.toContain(id);
    // Nor any private repo's name from the run's data.
    for (const repo of REPOS.filter((each) => each.private)) expect(textOf(seen)).not.toContain(repo.name);
  });

  test("counts public and named repos, and names anonymous rows by number", () => {
    const seen = strangers(exposed(), undefined);
    const byName = seen.rows.find((row) => row.what === "Repos by name");
    expect(byName?.now).toBe("1 public repo, 1 private repo you named");
    expect(byName?.visibility).toBe(true);
  });
});

describe("strangers, with a draft", () => {
  const file = publish(collected([], []), config());

  test("an unchanged draft says Same everywhere and marks nothing", () => {
    const seen = strangers(file, draft());
    expect(seen.rows.every((row) => row.after === SAME && row.marks.length === 0)).toBe(true);
    expect(changedIn(seen.rows, "data")).toBe(0);
  });

  test("Count repos you don't own turned on shows more in each output it reaches", () => {
    const seen = strangers(file, editDraft(draft(), [{ path: ["countReposYouDontOwn"], value: true }]));
    const marked = seen.rows.filter((row) => row.marks.length > 0);
    expect(marked.map((row) => [row.output, row.what, row.after, row.marks])).toEqual([
      ["data", "Work in repos you don't own", "Your PRs, reviews and issues", ["more"]],
      ["cards", "Profile card's total", "Adds your work in repos you don't own", ["more"]],
      ["dashboard", "Overview's figures", "Follow the data file's changes", ["more"]],
    ]);
    expect([changedIn(seen.rows, "data"), changedIn(seen.rows, "cards"), changedIn(seen.rows, "dashboard")]).toEqual([
      1, 1, 1,
    ]);
  });

  test("each excluded path has its own row, marked by its own change", () => {
    const seen = strangers(
      file,
      editDraft(draft(), [{ path: ["exclude", 0] }, { path: ["exclude", 0], value: "vendor/**" }]),
    );
    const lines = seen.rows.filter((row) => row.output === "data" && row.settings.includes("exclude"));
    expect(lines.map((row) => [row.what, row.now, row.after, row.marks])).toEqual([
      ["Lines in docs/**", "Left out", "Counted", ["more"]],
      ["Lines in vendor/**", "Counted", "Left out", ["less"]],
    ]);
    // On the cards, both changes reach the languages: either mark.
    expect(seen.rows.find((row) => row.what === "Languages and lines")?.marks).toEqual(["more", "less"]);
  });

  test("a change with no mark, such as lines in shared commits, still counts as changed", () => {
    const seen = strangers(file, editDraft(draft(), [{ path: ["coAuthoredLines"], value: "full" }]));
    const row = seen.rows.find((each) => each.what === "Lines in shared commits");
    expect(row?.marks).toEqual([]);
    expect(row && rowChanged(row)).toBe(true);
    expect(seen.rows.filter(rowChanged).map((each) => each.what)).toEqual(["Lines in shared commits"]);
  });

  test("the count turned on outside Settings' controls waits, on each line it reaches", () => {
    const seen = strangers(file, editDraft(draft(), [{ path: ["private", "showCount"], value: true }]));
    const waiting = seen.rows.filter((row) => row.marks.includes("waits"));
    expect(waiting.map((row) => [row.output, row.what, row.after])).toEqual([
      ["data", "How many private repos", "Published"],
      ["cards", "Line under the total", "Repos, with how many are private"],
      ["dashboard", "The Overview's line", "Repos, with how many are private"],
    ]);
  });
});

describe("strangers, names and reviews", () => {
  const file = publish(collected([], []), config());

  test("an owner and a named repo added say so on Repos by name, and wait", () => {
    const seen = strangers(
      file,
      editDraft(draft(), [
        { path: ["named", "owners", 0], value: "acme" },
        { path: ["named", "repos", 0], value: ID.named },
      ]),
    );
    const row = seen.rows.find((each) => each.what === "Repos by name");
    expect(row?.after).toMatch(/, 1 new owner added, 1 private repo you named$/);
    expect(row?.marks).toEqual(["waits"]);
  });

  test("owners taken off are counted in any number, and a named repo lowers the count only if it was published", () => {
    const named = publish(
      { ...smallYear(), repos: REPOS },
      config({ named: { repos: [ID.named], owners: ["acme", "octo-org"] } }),
    );
    const opened = openDraft(
      FILE.replace(
        "countReposYouDontOwn: false\n",
        `countReposYouDontOwn: false\nnamed:\n  repos: [${ID.named}, ${ID.p1}]\n  owners: [acme, octo-org]\n`,
      ),
    );
    if (!opened.ok) throw new Error("The test file should open.");
    const row = (edits: Parameters<typeof editDraft>[1]) =>
      strangers(named, editDraft(opened.draft, edits)).rows.find((each) => each.what === "Repos by name");
    // Both owners off: "2 owners taken off", never "owners's".
    expect(row([{ path: ["named", "owners"] }])?.after).toContain("2 owners taken off");
    // ID.p1 was never approved, so never published: taking it off leaves the published count as it was.
    const before = row([])?.now;
    expect(row([{ path: ["named", "repos", 1] }])?.after).toBe(SAME);
    // The published one taken off: none named after.
    expect(row([{ path: ["named", "repos", 0] }])?.after).not.toContain("you named");
    expect(before).toContain("1 private repo you named");
  });

  test("first-review times turned on waits on its own line", () => {
    const seen = strangers(file, editDraft(draft(), [{ path: ["firstReviewTimes"], value: true }]));
    const row = seen.rows.find((each) => each.what === "First-review times");
    expect([row?.now, row?.after, row?.marks]).toEqual(["Not published", "Published", ["waits"]]);
    expect(seen.rows.filter(rowChanged).map((each) => each.what)).toEqual(["First-review times"]);
  });
});

describe("profileOutlines", () => {
  const file = publish(collected([], []), config());
  const after = (edits: Parameters<typeof editDraft>[1]) =>
    profileOutlines(strangers(file, editDraft(draft(), edits)).rows);

  test("none for a draft that doesn't change the profile card", () => {
    expect(profileOutlines(strangers(file, draft()).rows)).toEqual({
      total: undefined,
      line: undefined,
      caption: "Your draft doesn't change the profile card.",
    });
    // Signed out, too: there's no draft to change it.
    expect(profileOutlines(strangers(file, undefined).rows).caption).toBe(
      "Your draft doesn't change the profile card.",
    );
  });

  test("the total, the line under it, or both, each named with its mark", () => {
    expect(after([{ path: ["countReposYouDontOwn"], value: true }])).toEqual({
      total: "more",
      line: undefined,
      caption:
        "Outlined: the total (Shows more, no approval), which your draft changes. The next run works out the new figures.",
    });
    expect(after([{ path: ["private", "showCount"], value: true }])).toEqual({
      total: undefined,
      line: "waits",
      caption:
        "Outlined: the line under it (Waits for approval), which your draft changes. The next run works out the new figures.",
    });
    expect(
      after([
        { path: ["countReposYouDontOwn"], value: true },
        { path: ["private", "showCount"], value: true },
      ]).caption,
    ).toBe(
      "Outlined: the total (Shows more, no approval) and the line under it (Waits for approval), which your draft changes. The next run works out the new figures.",
    );
  });
});

describe("strangers, a Private project row after you save", () => {
  // A published file with one anonymous row at Everything, and a tallied.yml that has it with no level of its own.
  const withRow = publish(collected([], []), config({ private: { anonymousRows: [{ id: ID.anon, number: 1 }] } }));
  const opened = () => {
    const result = openDraft(`${FILE}private:\n  anonymousRows:\n    - id: ${ID.anon}\n      number: 1\n`);
    if (!result.ok) throw new Error("The test file should open.");
    return result.draft;
  };
  const projectRow = (seen: ReturnType<typeof strangers>) => seen.rows.find((row) => row.what === "Private project 1");

  test("follows the level the draft gives the row, by its node ID, and marks it", () => {
    const seen = strangers(withRow, editDraft(opened(), [{ path: ["private", "anonymousShow"], value: "counts" }]));
    expect(projectRow(seen)).toMatchObject({ now: "Everything", after: "Counts", marks: ["less"] });
    expect(JSON.stringify(seen)).not.toContain(ID.anon);
  });

  test("a row the draft drops stops publishing", () => {
    const seen = strangers(withRow, editDraft(opened(), [{ path: ["private", "anonymousRows"] }]));
    expect(projectRow(seen)).toMatchObject({ now: "Everything", after: "Not published", marks: ["less"] });
  });
});

describe("visibilityLine", () => {
  const file = publish(collected([], []), config());

  test("none when no repo changed visibility", () => {
    expect(visibilityLine(file)).toBeUndefined();
  });

  test("a repo made public is named beside its old row's number", () => {
    expect(
      visibilityLine({ ...file, visibility: { madePublic: [{ number: 2, name: "octo-cat/widget" }], madePrivate: 0 } }),
    ).toBe(
      "1 repo went public since the last publish: Private project 2 is now octo-cat/widget, and older files can link the two.",
    );
  });

  test("none when the file lists nothing that changed", () => {
    expect(visibilityLine({ ...file, visibility: { madePublic: [], madePrivate: 0 } })).toBeUndefined();
  });

  test("a repo made private is only counted", () => {
    expect(visibilityLine({ ...file, visibility: { madePublic: [], madePrivate: 2 } })).toBe(
      "2 repos went private since the last publish.",
    );
    expect(
      visibilityLine({
        ...file,
        visibility: {
          madePublic: [
            { number: 2, name: "octo-cat/widget" },
            { number: 5, name: "octo-cat/gadget" },
          ],
          madePrivate: 1,
        },
      }),
    ).toBe(
      "2 repos went public since the last publish: Private project 2 is now octo-cat/widget and Private project 5 is now octo-cat/gadget, and older files can link each pair. 1 repo went private.",
    );
  });
});
