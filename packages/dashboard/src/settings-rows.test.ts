import { describe, expect, test } from "bun:test";
import { type DataFile, numberReuseIssues, publish, SCHEMA_VERSION } from "@tallied/core";
import { config, EXPOSE, ID, REPOS, smallYear } from "@tallied/core/test-data";
import { type Draft, draftShown, editDraft, openDraft, openedShown, publishedShown } from "./settings-draft.ts";
import {
  addEdits,
  figuresOf,
  idProblem,
  levelEdits,
  NOTHING_YET,
  type RowView,
  removeEdits,
  restoreEdits,
  rowsOf,
} from "./settings-rows.ts";

const NEW_ID = "R_kgDOnewrow";

/**
 * A published file whose anonymous row, Private project 1 (ID.anon), has two days, and which retired number 2.
 */
function site(): DataFile {
  const file = publish(
    { ...smallYear(), repos: REPOS },
    config({
      ...EXPOSE,
      private: {
        anonymousRows: [{ id: ID.anon, number: 1 }],
        retiredNumbers: [2],
      },
    }),
  );
  const key = file.repos.find((repo) => repo.kind === "anonymous")?.key ?? "";
  const [first, second] = file.repoDays;
  if (first === undefined || second === undefined) throw new Error("The test data should have two days.");
  return { ...file, repoDays: [...file.repoDays, { ...first, repo: key }, { ...second, repo: key }] };
}

/** tallied.yml with the published row, number 2 retired, and `rows` more lines under anonymousRows. */
const fileWith = (rows = "") => `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
named:
  repos: [${ID.named}]
private:
  anonymousRows:
    - id: ${ID.anon}
      number: 1
${rows}  retiredNumbers: [2]
`;

const open = (text = fileWith()): Draft => {
  const opened = openDraft(text);
  if (!opened.ok) throw new Error(`The test file should open: ${JSON.stringify(opened.issues)}`);
  return opened.draft;
};

const rowsFor = (draft: Draft, file: DataFile) => rowsOf(draftShown(draft), openedShown(draft), file);

const rowAt = (draft: Draft, file: DataFile, number: number): RowView => {
  const row = rowsFor(draft, file).rows.find((each) => each.number === number);
  if (row === undefined) throw new Error(`No row ${number}.`);
  return row;
};

describe("figuresOf", () => {
  test("a row's commits and lines changed, or its PRs where its level leaves lines out", () => {
    const file = site();
    const [first, second] = file.repoDays;
    const lines =
      (first?.linesAdded ?? 0) + (first?.linesRemoved ?? 0) + (second?.linesAdded ?? 0) + (second?.linesRemoved ?? 0);
    const commits = (first?.commits ?? 0) + (second?.commits ?? 0);
    expect(figuresOf(file).get(1)).toBe(`${commits} commits · ${lines} lines changed`);
    // At Counts, the file has no lines for the row, so its PRs are named instead.
    const key = file.repos.find((repo) => repo.kind === "anonymous")?.key;
    const stripped = {
      ...file,
      repoDays: file.repoDays.map((day) => {
        if (day.repo !== key) return day;
        const { linesAdded: _added, linesRemoved: _removed, ...counted } = day;
        return counted;
      }),
    };
    const prs = (first?.prsOpened ?? 0) + (second?.prsOpened ?? 0);
    expect(figuresOf(stripped).get(1)).toBe(`${commits} commits · ${prs} PRs`);
  });

  test("a published row with no days says so", () => {
    const file = site();
    expect(figuresOf({ ...file, repoDays: [] }).get(1)).toBe(NOTHING_YET);
  });
});

describe("rowsOf", () => {
  test("signed out, the published rows by number, with their figures and never an ID", () => {
    const file = site();
    const rows = rowsOf(publishedShown(file), undefined, file);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ number: 1, id: undefined, state: "kept", show: "everything" });
    expect(rows.rows[0]?.figures).toBeDefined();
    expect(JSON.stringify(rows)).not.toContain(ID.anon);
    expect(rows.retired).toEqual([2]);
  });

  test("a draft's rows in the file's order, the default level as Default, and the next number past every one used", () => {
    const draft = open(fileWith(`    - id: ${NEW_ID}\n      number: 5\n      show: counts\n`));
    const rows = rowsFor(draft, site());
    expect(rows.rows.map((row) => [row.number, row.index, row.level, row.show, row.state])).toEqual([
      [1, 0, "default", "everything", "kept"],
      [5, 1, "counts", "counts", "kept"],
    ]);
    expect(rows.next).toBe(6);
  });

  test("the next number skips one the last publish retired or showed, even when tallied.yml no longer has it", () => {
    const file = site();
    const draft = open(`schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
`);
    // tallied.yml has no rows or retired numbers, but the site published row 1 and retired 2.
    expect(rowsFor(draft, file).next).toBe(3);
  });

  test("a row's figures are the site's only while it's the same repo on that number", () => {
    const moved = open(fileWith().replace(`id: ${ID.anon}`, `id: ${NEW_ID}`));
    expect(rowsFor(moved, site()).rows[0]?.figures).toBeUndefined();
    expect(rowsFor(open(), site()).rows[0]?.figures).toBeDefined();
  });

  test("a removed row stays in its number's place", () => {
    const file = site();
    const draft = open(fileWith(`    - id: ${NEW_ID}\n      number: 5\n`));
    const removed = editDraft(draft, removeEdits(rowAt(draft, file, 1), rowsFor(draft, file), file));
    expect(rowsFor(removed, file).rows.map((row) => [row.number, row.state, row.index])).toEqual([
      [1, "removed", undefined],
      [5, "kept", 0],
    ]);
  });

  test("no number left past the largest", () => {
    const draft = open(fileWith(`    - id: ${NEW_ID}\n      number: 999\n`));
    expect(rowsFor(draft, site()).next).toBeUndefined();
  });
});

describe("idProblem", () => {
  const rows = () => rowsFor(open(), site());

  test("an ID in either of GitHub's forms can be added", () => {
    expect(idProblem(NEW_ID, rows(), [])).toBeUndefined();
    expect(idProblem(` ${NEW_ID} `, rows(), [])).toBeUndefined();
    expect(idProblem(ID.legacy, rows(), [])).toBeUndefined();
  });

  test("blank, a name, a link or an owner's ID is refused", () => {
    expect(idProblem("  ", rows(), [])).toBe("Type a repo's ID first.");
    for (const typed of ["octo-cat/secret", "https://github.com/octo-cat/secret", "O_kgDOacme01", "R_ab"])
      expect(idProblem(typed, rows(), [])).toStartWith("That isn't a repo's ID.");
  });

  test("a repo that's already a row, removed in the draft, or named is refused by its place", () => {
    expect(idProblem(ID.anon, rows(), [])).toBe("That repo is already Private project 1.");
    const draft = open();
    const removed = editDraft(draft, removeEdits(rowAt(draft, site(), 1), rowsFor(draft, site()), site()));
    expect(idProblem(ID.anon, rowsFor(removed, site()), [])).toBe(
      "That repo is Private project 1, removed in this draft. Restore it instead.",
    );
    expect(idProblem(ID.named, rows(), [ID.named])).toBe(
      "That repo is shown by name, in named repos. A repo is either named or anonymous.",
    );
  });

  test("every number taken is refused", () => {
    const full = rowsFor(open(fileWith(`    - id: ${NEW_ID}\n      number: 999\n`)), site());
    expect(idProblem("R_kgDOanother", full, [])).toBe("Every number up to 999 is taken or retired.");
  });
});

describe("the rows' edits", () => {
  test("adding gives the next number on the rows' level, and the run would take it", () => {
    const draft = open();
    const rows = rowsFor(draft, site());
    const added = editDraft(draft, addEdits(NEW_ID, rows, 1));
    expect(added.issues).toEqual([]);
    expect(added.config.private.anonymousRows.at(-1)).toEqual({ id: NEW_ID, number: 3, show: "everything" });
    expect(rowAt(added, site(), 3).state).toBe("added");
    expect(numberReuseIssues(added.config, site().settings)).toEqual([]);
  });

  test("a row's level set, then back to Default", () => {
    const draft = open();
    const counts = editDraft(draft, levelEdits(0, "counts"));
    expect(counts.text).toContain("show: counts");
    expect(rowAt(counts, site(), 1).level).toBe("counts");
    const back = editDraft(counts, levelEdits(0, "default"));
    expect(back.text).toBe(draft.text);
  });

  test("removing a published row retires its number, which the run's check takes, and Restore undoes both", () => {
    const file = site();
    const draft = open(fileWith().replace("  retiredNumbers: [2]\n", ""));
    const removed = editDraft(draft, removeEdits(rowAt(draft, file, 1), rowsFor(draft, file), file));
    expect(removed.issues).toEqual([]);
    expect(removed.config.private.anonymousRows).toEqual([]);
    expect(removed.config.private.retiredNumbers).toEqual([1]);
    // Still listed, struck through, until Save.
    expect(rowAt(removed, file, 1)).toMatchObject({ state: "removed", index: undefined });
    // Number 2, which the site retired, is missing from this file, so that's still refused; number 1 isn't.
    expect(numberReuseIssues(removed.config, file.settings).map((issue) => issue.message)).toEqual([
      "is missing 2, which an earlier publish retired; a retired number stays on the list",
    ]);
    const restored = editDraft(removed, restoreEdits(rowAt(removed, file, 1), rowsFor(removed, file), 0));
    expect(restored.config).toEqual(draft.config);
  });

  test("removing a row the site never published retires nothing", () => {
    const file = site();
    const draft = open(fileWith(`    - id: ${NEW_ID}\n      number: 7\n`));
    const edits = removeEdits(rowAt(draft, file, 7), rowsFor(draft, file), file);
    expect(edits).toEqual([{ path: ["private", "anonymousRows", 1] }]);
  });

  test("Restore of a row the site never published puts it back with nothing to take off the retired list", () => {
    const file = site();
    const draft = open(fileWith(`    - id: ${NEW_ID}\n      number: 7\n`));
    const removed = editDraft(draft, removeEdits(rowAt(draft, file, 7), rowsFor(draft, file), file));
    expect(rowAt(removed, file, 7).state).toBe("removed");
    const restored = editDraft(removed, restoreEdits(rowAt(removed, file, 7), rowsFor(removed, file), 1));
    expect(restored.config).toEqual(draft.config);
  });

  test("a row added in the draft and removed again goes, with nothing to restore", () => {
    const file = site();
    const draft = open();
    const added = editDraft(draft, addEdits(NEW_ID, rowsFor(draft, file), 1));
    const gone = editDraft(added, removeEdits(rowAt(added, file, 3), rowsFor(added, file), file));
    expect(rowsFor(gone, file).rows.map((row) => row.number)).toEqual([1]);
    expect(gone.config).toEqual(draft.config);
  });

  test("Restore puts back a row's own level", () => {
    const file = site();
    const draft = open(fileWith().replace("      number: 1\n", "      number: 1\n      show: lines\n"));
    const removed = editDraft(draft, removeEdits(rowAt(draft, file, 1), rowsFor(draft, file), file));
    const restored = editDraft(removed, restoreEdits(rowAt(removed, file, 1), rowsFor(removed, file), 0));
    expect(restored.config.private.anonymousRows).toEqual([{ id: ID.anon, number: 1, show: "lines" }]);
    expect(restored.config.private.retiredNumbers).toEqual([2]);
  });

  test("a row that's already removed, or with no number left, makes no edit", () => {
    const file = site();
    const draft = open();
    const removed = editDraft(draft, removeEdits(rowAt(draft, file, 1), rowsFor(draft, file), file));
    expect(removeEdits(rowAt(removed, file, 1), rowsFor(removed, file), file)).toEqual([]);
    const full = rowsFor(open(fileWith(`    - id: ${NEW_ID}\n      number: 999\n`)), file);
    expect(addEdits("R_kgDOanother", full, 2)).toEqual([]);
  });
});
