import { describe, expect, test } from "bun:test";
import { type DataFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config, day, ID, repo } from "@tallied/core/test-data";
import { draftShown, editDraft, openDraft, openedShown } from "./settings-draft.ts";
import {
  addGroupEdits,
  addRepoEdits,
  countEdits,
  draftGroups,
  groupStatuses,
  groupWaits,
  MAX_GROUPS,
  membersText,
  newLabel,
  pairGroups,
  publishedGroups,
  removeGroupEdits,
  removeRepoEdits,
  renameEdits,
  repoProblem,
  repoTyped,
  repoWords,
  type ShownGroup,
  sourceEdits,
} from "./settings-groups.ts";
import { groupMarks, marksOf } from "./settings-marks.ts";
import { pullRequestBody } from "./settings-save.ts";
import { strangers } from "./settings-strangers.ts";
import { changesBetween } from "./settings-summary.ts";
import { heldText } from "./stats.ts";

const SOURCES = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
  - label: s2
    kind: github
    secret: TALLIED_SOURCE_2
`;
const PRIVATE_ID = "R_kgDOclient1";
const GROUPS = `${SOURCES}groups:
  - label: All
    sources: [s1, s2]
  - label: Open source
    repos: [octo-cat/site]
  - label: Client
    repos: [${PRIVATE_ID}]
cards:
  scoped:
    - { card: profile, group: Client }
    - { card: languages, group: All }
    - { card: activity, group: Client }
`;

const open = (text: string) => {
  const opened = openDraft(text);
  if (!opened.ok) throw new Error(`The test file should open: ${JSON.stringify(opened.issues)}`);
  return opened.draft;
};

/** A published file whose settings list the groups, Client approved with one private repo, Side project held. */
function published(extra: Partial<DataFile> = {}): DataFile {
  const file = publish(
    collected([repo(ID.pub, "octo-cat/site", false, ["Studio"])], [day("2026-11-20", ID.pub, 3)]),
    config(),
  );
  return {
    ...file,
    settings: {
      ...file.settings,
      groups: [{ label: "Studio" }, { label: "Client" }, { label: "Side project" }],
      privateGroups: [{ label: "Client", fingerprint: "f".repeat(16) }],
    },
    heldGroups: ["Side project"],
    ...extra,
  };
}

const group = (label: string, extra: Partial<ShownGroup> = {}): ShownGroup => ({
  label,
  sources: [],
  repos: [],
  countReposYouDontOwn: undefined,
  ...extra,
});

describe("the draft's groups", () => {
  test("a file listing none has one group, All, holding every source", () => {
    const draft = open(SOURCES);
    expect(draftGroups(draft.text, draft.config)).toEqual({
      implicit: true,
      groups: [{ label: "All", sources: ["s1", "s2"], repos: [], countReposYouDontOwn: undefined }],
    });
  });

  test("while the text's groups aren't a list of groups, the last valid config's", () => {
    const draft = open(GROUPS);
    const broken = editDraft(draft, [{ path: ["groups"], value: "not a list" }]);
    expect(broken.issues.length).toBeGreaterThan(0);
    expect(draftGroups(broken.text, broken.config).groups.map((each) => each.label)).toEqual([
      "All",
      "Open source",
      "Client",
    ]);
  });

  test("the groups as the text lists them, each with its sources, repos and own count setting", () => {
    const draft = open(
      GROUPS.replace("    repos: [octo-cat/site]\n", "    repos: [octo-cat/site]\n    countReposYouDontOwn: false\n"),
    );
    expect(draftGroups(draft.text, draft.config).groups[1]).toEqual({
      label: "Open source",
      sources: [],
      repos: ["octo-cat/site"],
      countReposYouDontOwn: false,
    });
    expect(draftShown(draft).groups?.groups.map((each) => each.label)).toEqual(["All", "Open source", "Client"]);
  });
});

describe("the edits", () => {
  test("adding the first group writes All out first, with every source, so the totals keep them", () => {
    const draft = open(SOURCES);
    const groups = draftGroups(draft.text, draft.config);
    const added = editDraft(draft, addGroupEdits(groups, newLabel(groups.groups), "s1"));
    expect(added.issues).toEqual([]);
    expect(draftShown(added).groups).toEqual({
      implicit: false,
      groups: [group("All", { sources: ["s1", "s2"] }), group("Group 2", { sources: ["s1"] })],
    });
  });

  test("adding to a list puts the group at the end, with a label not in use", () => {
    const draft = open(GROUPS);
    const groups = draftGroups(draft.text, draft.config);
    expect(newLabel([group("Group 4"), group("A"), group("B")])).toBe("Group 5");
    const added = editDraft(draft, addGroupEdits(groups, newLabel(groups.groups), "s1"));
    expect(draftShown(added).groups?.groups.at(-1)?.label).toBe("Group 4");
  });

  test("renaming takes the extra cards that count the group along", () => {
    const draft = open(GROUPS);
    const renamed = editDraft(draft, renameEdits(2, "Client", "Clients", draft.config.cards.scoped));
    expect(renamed.issues).toEqual([]);
    expect(renamed.config.cards.scoped).toEqual([
      { card: "profile", group: "Clients" },
      { card: "languages", group: "All" },
      { card: "activity", group: "Clients" },
    ]);
  });

  test("removing takes the extra cards that count the group out first, and the last group can't go", () => {
    const draft = open(GROUPS);
    const groups = draftGroups(draft.text, draft.config).groups;
    const edits = removeGroupEdits(2, groups, draft.config.cards.scoped);
    expect(edits).toEqual([
      { path: ["cards", "scoped", 2] },
      { path: ["cards", "scoped", 0] },
      { path: ["groups", 2] },
    ]);
    const removed = editDraft(draft, edits ?? []);
    expect(removed.issues).toEqual([]);
    expect(removed.config.cards.scoped).toEqual([{ card: "languages", group: "All" }]);
    expect(removeGroupEdits(0, [group("All")], [])).toBeUndefined();
  });

  test("a source ticked in once and out at every place it's listed; a repo added at the end and taken out by place", () => {
    const one = group("Open source", { sources: ["s2", "s1", "s2"], repos: ["a/b"] });
    expect(sourceEdits(1, one, "s1", true)).toEqual([]);
    expect(sourceEdits(1, group("X"), "s1", true)).toEqual([{ path: ["groups", 1, "sources", 0], value: "s1" }]);
    expect(sourceEdits(1, one, "s2", false)).toEqual([
      { path: ["groups", 1, "sources", 2] },
      { path: ["groups", 1, "sources", 0] },
    ]);
    expect(addRepoEdits(1, one, "c/d")).toEqual([{ path: ["groups", 1, "repos", 1], value: "c/d" }]);
    expect(removeRepoEdits(1, 0)).toEqual([{ path: ["groups", 1, "repos", 0] }]);
    expect(countEdits(1, true)).toEqual([{ path: ["groups", 1, "countReposYouDontOwn"], value: true }]);
  });

  test("each edit makes a file the run takes", () => {
    let draft = open(GROUPS);
    const groups = () => draftGroups(draft.text, draft.config).groups;
    draft = editDraft(draft, sourceEdits(1, groups()[1] ?? group("x"), "s2", true));
    draft = editDraft(draft, countEdits(1, true));
    draft = editDraft(draft, addRepoEdits(1, groups()[1] ?? group("x"), "acme/kit"));
    expect(draft.issues).toEqual([]);
    expect(groups()[1]).toEqual(
      group("Open source", { sources: ["s2"], repos: ["octo-cat/site", "acme/kit"], countReposYouDontOwn: true }),
    );
  });

  test("twenty groups at most, as the schema allows: the run refuses a twenty-first", () => {
    const listed = (count: number) =>
      `${SOURCES}groups:\n${Array.from({ length: count }, (_, i) => `  - label: G${i}\n    sources: [s1]\n`).join("")}`;
    expect(openDraft(listed(MAX_GROUPS)).ok).toBe(true);
    expect(openDraft(listed(MAX_GROUPS + 1)).ok).toBe(false);
  });

  test("a label the run refuses, blank or another group's, is the draft's problem at that group's label", () => {
    const draft = open(GROUPS);
    const scoped = draft.config.cards.scoped;
    const blank = editDraft(draft, renameEdits(2, "Client", "", scoped));
    expect(blank.issues.map((issue) => issue.path)).toContain("/groups/2/label");
    const taken = editDraft(draft, renameEdits(2, "Client", "All", scoped));
    expect(taken.issues.map((issue) => issue.path)).toContain("/groups/2/label");
  });
});

describe("pairing groups", () => {
  test("by label first, so a group removed and another added aren't a chain of renames", () => {
    const opened = [group("All"), group("Open source"), group("Client"), group("Side project")];
    const draft = [group("All"), group("Client"), group("Side project"), group("Group 5")];
    const pairs = pairGroups(opened, draft);
    expect(pairs.before.map((each) => each?.label)).toEqual(["All", "Client", "Side project", undefined]);
    expect(pairs.removed.map((each) => each.label)).toEqual(["Open source"]);
  });

  test("two groups with one label, as while one is typed, pair the first and leave the other added", () => {
    const pairs = pairGroups([group("All"), group("Client")], [group("All"), group("All")]);
    expect(pairs.before.map((each) => each?.label)).toEqual(["All", undefined]);
    expect(pairs.removed.map((each) => each.label)).toEqual(["Client"]);
  });

  test("a new label at a group's own place is a rename, but not a swap of two labels", () => {
    const opened = [group("All"), group("Client")];
    expect(pairGroups(opened, [group("All"), group("Clients")]).before[1]?.label).toBe("Client");
    const swapped = pairGroups(opened, [group("Client"), group("All")]);
    expect(swapped.before.map((each) => each?.label)).toEqual(["Client", "All"]);
    expect(swapped.removed).toEqual([]);
  });

  test("what waits: renamed after its approval, or one new repo by ID under a label not approved", () => {
    const approved = new Set(["Client"]);
    const one = group("New", { repos: [PRIVATE_ID] });
    expect(
      groupWaits(group("Clients", { repos: [PRIVATE_ID] }), group("Client", { repos: [PRIVATE_ID] }), approved),
    ).toBe("renamed");
    expect(groupWaits(one, undefined, approved)).toBe("one-repo");
    expect(groupWaits(one, one, approved)).toBeUndefined();
    expect(groupWaits(group("Client", { repos: [PRIVATE_ID] }), undefined, approved)).toBeUndefined();
    expect(groupWaits(group("New", { repos: ["acme/kit"] }), undefined, approved)).toBeUndefined();
    expect(groupWaits(group("New", { sources: ["s1"], repos: [PRIVATE_ID] }), undefined, approved)).toBeUndefined();
  });

  test("a repo in words, never by its ID", () => {
    expect(repoWords(PRIVATE_ID, 1)).toBe("Repo 2, by its ID");
    expect(repoWords("acme/kit", 0)).toBe("acme/kit");
  });
});

describe("a repo as typed", () => {
  test("an ID, a public owner/name or a github.com address of one, or neither", () => {
    expect(repoTyped(` ${PRIVATE_ID} `)).toEqual({ kind: "id", repo: PRIVATE_ID });
    expect(repoTyped("acme/kit")).toEqual({ kind: "name", repo: "acme/kit" });
    expect(repoTyped("https://github.com/acme/kit/")).toEqual({ kind: "name", repo: "acme/kit" });
    expect(repoTyped("acme")).toEqual({ kind: "neither" });
    expect(repoTyped("acme/..")).toEqual({ kind: "neither" });
  });

  test("blank, neither, or already in the group is refused before GitHub is asked", () => {
    const one = group("Open source", { repos: ["Acme/Kit"] });
    expect(repoProblem("", one)).toMatch(/^Type a repo first/);
    expect(repoProblem("acme", one)).toMatch(/^That isn't a repo/);
    expect(repoProblem("acme/kit", one)).toBe("That repo is already in this group.");
    expect(repoProblem("acme/other", one)).toBeUndefined();
  });

  test("a group's members in words, never an ID", () => {
    expect(membersText(group("A", { sources: ["s1", "s2"], repos: ["a/b", PRIVATE_ID] }))).toBe(
      "s1, s2 · 1 public repo · 1 repo by ID",
    );
    expect(membersText(group("A"))).toBe("Nothing in it yet");
  });
});

describe("each group's status", () => {
  const file = published();

  test("held by the last run, renamed after its approval, and the extra cards that count it", () => {
    const opened = [group("Client", { repos: [PRIVATE_ID] }), group("Side project", { sources: ["s1"] })];
    const draft = [group("Clients", { repos: [PRIVATE_ID] }), group("Side project", { sources: ["s1"] })];
    const scoped = [{ card: "profile" as const, group: "Clients" }];
    expect(groupStatuses(draft, opened, file, scoped)).toEqual([
      { held: false, renamedFrom: "Client", waits: "renamed", cards: 1 },
      { held: true, renamedFrom: undefined, waits: undefined, cards: 0 },
    ]);
  });

  test("a new group with one repo by its ID may wait; one already as opened doesn't", () => {
    const opened = [group("Studio", { sources: ["s1"] })];
    const draft = [group("Studio", { sources: ["s1"] }), group("New", { repos: [PRIVATE_ID] })];
    expect(groupStatuses(draft, opened, file, [])[1]).toMatchObject({ renamedFrom: undefined, waits: "one-repo" });
    expect(groupStatuses(draft, draft, file, [])[1]).toMatchObject({ waits: undefined });
  });
});

describe("the groups' marks", () => {
  const approved = published().settings;
  const implicit = { implicit: true, groups: [group("All", { sources: ["s1"] })] };
  const listed = (groups: ShownGroup[]) => ({ implicit: false, groups });

  test("nothing while the file lists no groups", () => {
    expect(groupMarks(implicit, implicit, approved)).toEqual([]);
  });

  test("a group renamed after its approval with one private repo waits, by its labels", () => {
    const marks = groupMarks(
      listed([group("Client", { repos: [PRIVATE_ID] })]),
      listed([group("Clients", { repos: [PRIVATE_ID] })]),
      approved,
    );
    expect(marks).toEqual([
      {
        kind: "waits",
        setting: "private-group",
        item: "group:Clients",
        labels: ["Clients", "Client"],
        text: "Group Clients: renamed from Client, approved with one private repo, so the new name waits",
      },
    ]);
  });

  test("added shows more, removed shows less, and a repo by ID is named by its place, never its ID", () => {
    const before = listed([group("All", { sources: ["s1"] }), group("Old", { sources: ["s1"] })]);
    const after = listed([
      group("All", { sources: ["s1", "s2"], repos: [PRIVATE_ID, "acme/kit"], countReposYouDontOwn: false }),
    ]);
    const marks = groupMarks(before, after, approved);
    expect(marks.map((mark) => [mark.kind, mark.text])).toEqual([
      ["more", "Group All: source s2 added"],
      ["more", "Group All: Repo 1, by its ID added"],
      ["more", "Group All: acme/kit added"],
      ["less", "Group All: Count repos you don't own turned off"],
      ["less", "Group Old: removed, its row stops publishing"],
    ]);
    expect(JSON.stringify(marks.map((mark) => mark.text))).not.toContain(PRIVATE_ID);
  });

  test("a source or repo taken out and the count turned on, and groups listed for the first time", () => {
    const before = listed([group("All", { sources: ["s1", "s2"], repos: ["acme/kit"] })]);
    const after = listed([group("All", { sources: ["s1"], countReposYouDontOwn: true })]);
    expect(groupMarks(before, after, approved).map((mark) => [mark.kind, mark.text])).toEqual([
      ["less", "Group All: source s2 taken out"],
      ["less", "Group All: acme/kit taken out"],
      ["more", "Group All: Count repos you don't own turned on"],
    ]);
    const first = groupMarks(
      implicit,
      listed([group("All", { sources: ["s1"] }), group("New", { sources: ["s1"] })]),
      approved,
    );
    expect(first.map((mark) => mark.text)).toEqual(["Group New: a new group, with its own row"]);
  });

  test("a group removed and another added: no false rename, the removed one marked", () => {
    const before = listed([
      group("All", { sources: ["s1"] }),
      group("Open source", { sources: ["s1"] }),
      group("Client", { repos: [PRIVATE_ID] }),
    ]);
    const after = listed([
      group("All", { sources: ["s1"] }),
      group("Client", { repos: [PRIVATE_ID] }),
      group("Group 4", { sources: ["s1"] }),
    ]);
    expect(groupMarks(before, after, approved).map((mark) => [mark.kind, mark.text])).toEqual([
      ["more", "Group Group 4: a new group, with its own row"],
      ["less", "Group Open source: removed, its row stops publishing"],
    ]);
  });

  test("Save's PR text puts each group label in a code span, so a label can't mention or link", () => {
    const sly = "@acme [x](https://example.com)";
    const body = pullRequestBody(
      groupMarks(
        listed([group("All", { sources: ["s1"] })]),
        listed([group("All", { sources: ["s1"] }), group(sly, { sources: ["s1"] })]),
        approved,
      ),
    );
    expect(body).toContain(`Group \`${sly}\`: a new group`);
    expect(body).not.toContain(`Group ${sly}`);
  });

  test("a rename's two labels each go in a code span, and a label that's also a word of the mark's own", () => {
    const renamed = groupMarks(
      listed([group("Client", { repos: [PRIVATE_ID] })]),
      listed([group("Clients", { repos: [PRIVATE_ID] })]),
      approved,
    );
    expect(pullRequestBody(renamed)).toContain(
      "Group `Clients`: renamed from `Client`, approved with one private repo",
    );
    const word = groupMarks(
      listed([group("All", { sources: ["s1"] })]),
      listed([group("All", { sources: ["s1"] }), group("Group", { sources: ["s1"] })]),
      approved,
    );
    expect(pullRequestBody(word)).toContain("- Group `Group`: a new group, with its own row");
  });

  test("a new group whose one repo is by its ID may wait, unless its label is approved", () => {
    const before = listed([group("All", { sources: ["s1"] })]);
    const marks = groupMarks(
      before,
      listed([group("All", { sources: ["s1"] }), group("New", { repos: [PRIVATE_ID] })]),
      approved,
    );
    expect(marks.filter((mark) => mark.kind === "waits").map((mark) => mark.text)).toEqual([
      "Group New: its one repo, by its ID, waits for approval if it's private and active",
    ]);
    const kept = groupMarks(
      before,
      listed([group("All", { sources: ["s1"] }), group("Client", { repos: [PRIVATE_ID] })]),
      approved,
    );
    expect(kept.filter((mark) => mark.kind === "waits")).toEqual([]);
  });

  test("the draft's marks list what waits first, and What strangers see's totals row follows the groups", () => {
    const file = published();
    const draft = open(GROUPS);
    const groups = draftGroups(draft.text, draft.config);
    const changed = editDraft(draft, [
      ...renameEdits(2, "Client", "Clients", draft.config.cards.scoped),
      ...addGroupEdits(groups, "Extra", "s1"),
    ]);
    expect(marksOf(changed, file.settings)[0]).toMatchObject({ kind: "waits", setting: "private-group" });
    const row = strangers(file, changed).rows.find((each) => each.what === "The year's totals and each day");
    expect(row).toMatchObject({ now: "For All and 3 groups", after: "For All and 4 groups" });
    expect(row?.marks).toContain("waits");
  });
});

describe("Review and save's group changes", () => {
  test("added, renamed, sources, repos by place, the count setting, and removed, by label", () => {
    const draft = open(GROUPS);
    const groups = draftGroups(draft.text, draft.config).groups;
    let changed = editDraft(draft, renameEdits(2, "Client", "Clients", draft.config.cards.scoped));
    changed = editDraft(changed, sourceEdits(1, groups[1] ?? group("x"), "s1", true));
    changed = editDraft(changed, countEdits(1, true));
    changed = editDraft(changed, addRepoEdits(2, groups[2] ?? group("x"), "R_kgDOclient2"));
    expect(changesBetween(openedShown(changed), draftShown(changed))).toEqual([
      { name: "Group Open source, source", from: undefined, to: "s1", setting: "groups", item: "group:Open source" },
      {
        name: "Group Open source, Count repos you don't own",
        from: "As the file's",
        to: "Counted",
        setting: "groups",
        item: "group:Open source",
      },
      { name: "Group's label", from: "Client", to: "Clients", item: "group:Clients" },
      {
        name: "Group Clients, repo",
        from: undefined,
        to: "Repo 2, by its ID",
        setting: "groups",
        item: "group:Clients",
      },
    ]);
    // A group added, and a source and a repo by ID taken out.
    const trimmed = editDraft(draft, [
      ...addGroupEdits(draftGroups(draft.text, draft.config), "Extra", "s1"),
      ...sourceEdits(0, groups[0] ?? group("x"), "s2", false),
      ...removeRepoEdits(2, 0),
    ]);
    expect(changesBetween(openedShown(trimmed), draftShown(trimmed))).toEqual([
      { name: "Group All, source", from: "s2", to: undefined, setting: "groups", item: "group:All" },
      { name: "Group Client, repo", from: "Repo 1, by its ID", to: undefined, setting: "groups", item: "group:Client" },
      { name: "Group", from: undefined, to: "Extra", setting: "groups", item: "group:Extra" },
    ]);
    const removed = editDraft(draft, removeGroupEdits(1, groups, draft.config.cards.scoped) ?? []);
    expect(changesBetween(openedShown(removed), draftShown(removed))).toEqual([
      { name: "Group", from: "Open source", to: undefined, setting: "groups", item: "group:Open source" },
    ]);
  });
});

describe("what the last publish shows", () => {
  test("each group's label with its year's commits, none for a group with no rows, and whether it was held", () => {
    const file = published();
    const groups = publishedGroups(file);
    expect(groups.map((each) => each.label)).toEqual(["Studio", "Client", "Side project"]);
    expect(groups[0]).toEqual({ label: "Studio", commits: 3, held: false });
    expect(groups[2]).toEqual({ label: "Side project", commits: undefined, held: true });
  });

  test("the Overview's line names the held groups, and says nothing when none was held", () => {
    expect(heldText(published())).toBe(
      "Held for the owner's approval: Side project. Its only active repo is private, so it has no figures yet.",
    );
    expect(heldText(published({ heldGroups: ["A", "B"] }))).toBe(
      "Held for the owner's approval: A and B. Each one's only active repo is private, so they have no figures yet.",
    );
    expect(heldText(published({ heldGroups: ["A", "B", "C"] }))).toBe(
      "Held for the owner's approval: A, B and C. Each one's only active repo is private, so they have no figures yet.",
    );
    const { heldGroups: _held, ...none } = published();
    expect(heldText(none)).toBeUndefined();
  });
});
