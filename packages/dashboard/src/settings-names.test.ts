import { describe, expect, test } from "bun:test";
import { type DataFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { config, EXPOSE, ID, REPOS, smallYear } from "@tallied/core/test-data";
import { type Draft, draftShown, editDraft, openDraft, openedShown, publishedShown } from "./settings-draft.ts";
import {
  accountText,
  addNamedEdits,
  addOwnerEdits,
  addOwnerProblem,
  namedProblem,
  namesOf,
  ownerProblem,
  removeNamedEdits,
  removeOwnerEdits,
  reviewTimesEdits,
} from "./settings-names.ts";
import { dayFigures, NOTHING_YET, removeEdits, rowsOf } from "./settings-rows.ts";

const NEW_ID = "R_kgDOnewone";

/** A published file naming octo-cat/named-app (ID.named) and the owner acme, with an anonymous row, Private project 1. */
function site(): DataFile {
  return publish({ ...smallYear(), repos: REPOS }, config({ ...EXPOSE, named: { ...EXPOSE.named, owners: ["acme"] } }));
}

const FILE = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
named:
  repos: [${ID.named}]
  owners: [acme]
private:
  anonymousRows:
    - id: ${ID.anon}
      number: 1
`;

const open = (text = FILE): Draft => {
  const opened = openDraft(text);
  if (!opened.ok) throw new Error(`The test file should open: ${JSON.stringify(opened.issues)}`);
  return opened.draft;
};

const namesFor = (draft: Draft, file = site()) =>
  namesOf(draftShown(draft), openedShown(draft), file, dayFigures(file));
const rowsFor = (draft: Draft, file = site()) => rowsOf(draftShown(draft), openedShown(draft), file);

describe("namesOf", () => {
  test("signed out: owners by login with their published repos, and named repos by name only, never an ID", () => {
    const file = site();
    const names = namesOf(publishedShown(file), undefined, file, dayFigures(file));
    expect(names.owners).toEqual([{ login: "acme", index: undefined, state: "kept", published: 0 }]);
    expect(names.repos).toEqual([]);
    expect(names.published.map((repo) => repo.name)).toEqual(["octo-cat/named-app"]);
    // What the last publish showed for it: here no days yet.
    expect(names.published[0]?.figures).toBe(NOTHING_YET);
    expect(JSON.stringify(names)).not.toContain(ID.named);
  });

  test("a draft's owners and repos in tallied.yml's order, each new one marked", () => {
    const draft = editDraft(open(), [...addOwnerEdits(" octo-org ", 1), ...addNamedEdits(NEW_ID, 1)]);
    const names = namesFor(draft);
    expect(names.owners.map((owner) => [owner.login, owner.index, owner.state])).toEqual([
      ["acme", 0, "kept"],
      ["octo-org", 1, "added"],
    ]);
    expect(names.repos).toEqual([
      { id: ID.named, index: 0, state: "kept" },
      { id: NEW_ID, index: 1, state: "added" },
    ]);
  });

  test("an owner counts the public repos the last publish showed under its login, whatever its case", () => {
    const file = site();
    const names = namesOf({ ...publishedShown(file), namedOwners: ["OCTO-CAT"] }, undefined, file, dayFigures(file));
    const shown = file.repos.filter((repo) => repo.kind === "public" && repo.name.startsWith("octo-cat/")).length;
    expect(shown).toBeGreaterThan(0);
    expect(names.owners[0]?.published).toBe(shown);
  });
});

describe("ownerProblem", () => {
  const names = () => namesFor(open());

  test("a login in GitHub's form that isn't listed or the site's own can be asked about", () => {
    expect(ownerProblem("octo-org", names(), "octo-cat")).toBeUndefined();
    expect(ownerProblem(" octo-org ", names(), undefined)).toBeUndefined();
  });

  test("blank, not a login, already listed in any case, or the site's own is refused", () => {
    expect(ownerProblem(" ", names(), "octo-cat")).toBe("Type a login first.");
    for (const typed of ["octo cat", "-octo", "octo--cat", "a".repeat(40), "https://github.com/acme"])
      expect(ownerProblem(typed, names(), "octo-cat")).toStartWith("That isn't a GitHub login");
    expect(ownerProblem("ACME", names(), "octo-cat")).toBe("ACME is already listed.");
    expect(ownerProblem("Octo-Cat", names(), "octo-cat")).toStartWith("That's this site's own account");
  });
});

describe("addOwnerProblem", () => {
  const names = () => namesFor(open());

  test("refuses what ownerProblem does, and a login GitHub finds no account for", () => {
    expect(addOwnerProblem("ACME", names(), "octo-cat", { state: "found", kind: "organization" })).toBe(
      "ACME is already listed.",
    );
    expect(addOwnerProblem(" nobody ", names(), "octo-cat", { state: "none" })).toBe(
      "No GitHub account is named nobody.",
    );
  });

  test("adds an account GitHub found, or one it couldn't be asked about, which waits for approval anyway", () => {
    expect(addOwnerProblem("octo-org", names(), "octo-cat", { state: "found", kind: "user" })).toBeUndefined();
    expect(addOwnerProblem("octo-org", names(), "octo-cat", { state: "unknown", problem: "Offline." })).toBeUndefined();
  });
});

describe("namedProblem", () => {
  test("a new ID can be added; blank, a name, one already named, or an anonymous row's is refused", () => {
    const draft = open();
    const names = namesFor(draft);
    const rows = rowsFor(draft);
    expect(namedProblem(` ${NEW_ID} `, names, rows)).toBeUndefined();
    expect(namedProblem("", names, rows)).toBe("Type a repo's ID first.");
    expect(namedProblem("octo-cat/secret", names, rows)).toStartWith("That isn't a repo's ID.");
    expect(namedProblem(ID.named, names, rows)).toBe("That repo is already shown by name.");
    expect(namedProblem(ID.anon, names, rows)).toBe(
      "That repo is Private project 1, an anonymous row. A repo is either named or anonymous.",
    );
  });

  test("a row removed in the draft is refused too, as naming it would tie the row's figures to its name", () => {
    const file = site();
    const draft = open();
    const row = rowsFor(draft, file).rows[0];
    if (row === undefined) throw new Error("The draft should have a row.");
    const removed = editDraft(draft, removeEdits(row, rowsFor(draft, file), file));
    expect(namedProblem(ID.anon, namesFor(removed, file), rowsFor(removed, file))).toStartWith(
      "That repo is Private project 1, removed in this draft.",
    );
  });
});

describe("the names' edits", () => {
  test("an owner and a repo added, then taken off, leave the file as it was", () => {
    const draft = open();
    const added = editDraft(draft, [...addOwnerEdits("octo-org", 1), ...addNamedEdits(NEW_ID, 1)]);
    expect(added.issues).toEqual([]);
    expect(added.config.named).toEqual({ repos: [ID.named, NEW_ID], owners: ["acme", "octo-org"] });
    const back = editDraft(added, [...removeOwnerEdits(1), ...removeNamedEdits(1)]);
    expect(back.config).toEqual(draft.config);
  });

  test("the last owner and repo taken off leave no empty lists behind", () => {
    const gone = editDraft(open(), [...removeOwnerEdits(0), ...removeNamedEdits(0)]);
    expect(gone.issues).toEqual([]);
    expect(gone.text).not.toContain("named:");
  });

  test("first-review times on, then off again, which takes the setting out", () => {
    const draft = open();
    const on = editDraft(draft, reviewTimesEdits(true));
    expect(on.text).toContain("firstReviewTimes: true");
    expect(draftShown(on).firstReviewTimes).toBe(true);
    expect(editDraft(on, reviewTimesEdits(false)).text).toBe(draft.text);
  });
});

describe("accountText", () => {
  test("says what GitHub found, or why it couldn't be asked", () => {
    expect(accountText("acme", { state: "checking" })).toBe("Checking acme on GitHub…");
    expect(accountText("acme", { state: "found", kind: "organization" })).toStartWith(
      "acme is an organization on GitHub.",
    );
    expect(accountText("ann", { state: "found", kind: "user" })).toStartWith("ann is a user on GitHub.");
    expect(accountText("nobody", { state: "none" })).toBe("No GitHub account is named nobody.");
    expect(accountText("acme", { state: "unknown", problem: "GitHub couldn't be reached to check it." })).toBe(
      "GitHub couldn't be reached to check it. You can still add it: a new owner waits for a run you approve.",
    );
  });
});
