import { describe, expect, test } from "bun:test";
import { readDataFile } from "../schema/read-data-file.ts";
import { checkShape } from "./leak-shape.ts";
import { type Fingerprint, gateGroups, soleRepoGroups } from "./private-groups.ts";
import { publish } from "./publish.ts";
import { collected, config, day, ID, repo } from "./publish-test-data.ts";

// Studio holds a public and a private repo; Client only a private one; Personal nothing active.
const STUDIO_PUBLIC = repo(ID.pub, "acme/site", false, ["Studio"]);
const STUDIO_PRIVATE = repo(ID.p1, "acme/secret-a", true, ["Studio"]);
const CLIENT_PRIVATE = repo(ID.p2, "acme/secret-b", true, ["Client"]);
const REPOS = [STUDIO_PUBLIC, STUDIO_PRIVATE, CLIENT_PRIVATE];
const DAYS = [day("2026-11-02", ID.pub, 1), day("2026-11-02", ID.p1, 2), day("2026-11-03", ID.p2, 3)];

/** A stand-in for the Action's keyed fingerprint: fixed per ID, never the ID itself. */
const fingerprint: Fingerprint = (label, id) =>
  label === "Client" && id === ID.p2 ? "00000000000000b2" : "00000000000000ff";

const settingsWith = (privateGroups: { label: string; fingerprint: string }[]) => ({
  ...publish(collected(REPOS, DAYS), config()).settings,
  privateGroups,
});

describe("soleRepoGroups", () => {
  test("a group whose only active repo is private, with its place and that repo's ID", () => {
    expect(soleRepoGroups(collected(REPOS, DAYS), config())).toEqual([{ index: 1, label: "Client", repo: ID.p2 }]);
  });

  test("a public repo with no activity left doesn't count, so the group's private repo is its only active one", () => {
    const quiet = [day("2026-11-02", ID.pub, 0), day("2026-11-02", ID.p1, 2), day("2026-11-03", ID.p2, 3)];
    expect(soleRepoGroups(collected(REPOS, quiet), config()).map((g) => g.label)).toEqual(["Studio", "Client"]);
  });

  test("the account's only active repo isn't held: the all-groups row already is its row", () => {
    const alone = collected([CLIENT_PRIVATE], [day("2026-11-03", ID.p2, 3)]);
    expect(soleRepoGroups(alone, config())).toEqual([]);
    const file = publish(alone, config());
    expect(file.days.some((row) => row.group === "Client")).toBe(true);
    expect(checkShape(alone, config(), file)).toEqual([]);
  });

  test("the only active private repo beside public ones is held: its sessions don't subtract from the totals", () => {
    const beside = collected(
      [STUDIO_PUBLIC, CLIENT_PRIVATE],
      [day("2026-11-02", ID.pub, 1), day("2026-11-03", ID.p2, 3)],
    );
    expect(soleRepoGroups(beside, config()).map((g) => g.label)).toEqual(["Client"]);
    expect(checkShape(beside, config(), publish(beside, config())).map((v) => v.rule)).toEqual([
      "private-group-not-approved",
    ]);
  });

  test("two active private repos, or a public one alone, aren't held", () => {
    const both = [STUDIO_PRIVATE, repo(ID.p3, "acme/secret-c", true, ["Studio"])];
    const days = [day("2026-11-02", ID.p1, 1), day("2026-11-02", ID.p3, 1)];
    expect(soleRepoGroups(collected(both, days), config())).toEqual([]);
    expect(soleRepoGroups(collected([STUDIO_PUBLIC], [day("2026-11-02", ID.pub, 1)]), config())).toEqual([]);
  });

  test("a named repo, or an anonymous row shown at everything, is left out; one at lines isn't", () => {
    const named = config({ named: { repos: [ID.p2] } });
    expect(soleRepoGroups(collected(REPOS, DAYS), named)).toEqual([]);
    const row = (show: string) => config({ private: { anonymousRows: [{ id: ID.p2, number: 1, show }] } });
    expect(soleRepoGroups(collected(REPOS, DAYS), row("everything"))).toEqual([]);
    expect(soleRepoGroups(collected(REPOS, DAYS), row("lines")).map((g) => g.label)).toEqual(["Client"]);
  });

  test("with first-review times on, a named repo or an everything row is held too: its own row never has them", () => {
    const reviews = { firstReviewTimes: true };
    const named = config({ ...reviews, named: { repos: [ID.p2] } });
    expect(soleRepoGroups(collected(REPOS, DAYS), named).map((g) => g.label)).toEqual(["Client"]);
    const row = config({ ...reviews, private: { anonymousRows: [{ id: ID.p2, number: 1, show: "everything" }] } });
    expect(soleRepoGroups(collected(REPOS, DAYS), row).map((g) => g.label)).toEqual(["Client"]);
    const input = collected(REPOS, DAYS);
    expect(checkShape(input, named, publish(input, named)).map((v) => v.rule)).toContain("private-group-not-approved");
    expect(checkShape(input, row, publish(input, row)).map((v) => v.rule)).toContain("private-group-not-approved");
    const held = publish(input, named, undefined, { published: [], held: new Set(["Client"]) });
    expect(checkShape(input, named, held)).toEqual([]);
  });
});

describe("gateGroups", () => {
  const groups = () => soleRepoGroups(collected(REPOS, DAYS), config());

  test("not approved before: waits, by its place, unless the run approves", () => {
    const waits = gateGroups(groups(), settingsWith([]), false, fingerprint);
    expect(waits.changes).toEqual([{ kind: "private-group", path: "/groups/1" }]);
    expect([...waits.held]).toEqual(["Client"]);
    expect(waits.published).toEqual([]);
    const approved = gateGroups(groups(), settingsWith([]), true, fingerprint);
    expect(approved.changes).toEqual([{ kind: "private-group", path: "/groups/1" }]);
    expect([...approved.held]).toEqual([]);
    expect(approved.published).toEqual([{ label: "Client", fingerprint: "00000000000000b2" }]);
  });

  test("approved before with the same repo: published, nothing waiting", () => {
    const gate = gateGroups(
      groups(),
      settingsWith([{ label: "Client", fingerprint: "00000000000000b2" }]),
      false,
      fingerprint,
    );
    expect(gate).toEqual({
      published: [{ label: "Client", fingerprint: "00000000000000b2" }],
      held: new Set(),
      changes: [],
      withoutKey: [],
    });
  });

  test("approved before with another repo: waits again", () => {
    const gate = gateGroups(
      groups(),
      settingsWith([{ label: "Client", fingerprint: "00000000000000ff" }]),
      false,
      fingerprint,
    );
    expect(gate.changes).toHaveLength(1);
    expect([...gate.held]).toEqual(["Client"]);
  });

  test("with no approved settings at all it waits, and a renamed group with the same repo waits too", () => {
    expect(gateGroups(groups(), undefined, false, fingerprint).changes).toHaveLength(1);
    const renamed = gateGroups(
      groups(),
      settingsWith([{ label: "Old name", fingerprint: "00000000000000b2" }]),
      false,
      fingerprint,
    );
    expect([...renamed.held]).toEqual(["Client"]);
  });

  test("without the key every such group waits, approved run or not, and isn't counted as a change", () => {
    for (const approve of [false, true]) {
      const gate = gateGroups(groups(), settingsWith([]), approve, undefined);
      expect(gate).toEqual({ published: [], held: new Set(["Client"]), changes: [], withoutKey: ["/groups/1"] });
    }
  });
});

describe("a held group in the data file", () => {
  test("is listed but has no daily rows, while its repo still counts in the all-groups total", () => {
    const input = collected(REPOS, DAYS);
    const file = publish(input, config(), undefined, { published: [], held: new Set(["Client"]) });
    expect(file.settings.groups.map((g) => g.label)).toContain("Client");
    expect(file.days.filter((row) => row.group === "Client")).toEqual([]);
    expect(file.days.find((row) => row.date === "2026-11-03" && row.group === null)?.commits).toBe(3);
    expect(file.settings.privateGroups).toEqual([]);
    expect(file.heldGroups).toEqual(["Client"]);
    expect(checkShape(input, config(), file)).toEqual([]);
    // The next run's baseline and the dashboard read it back with the reader.
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
  });

  test("names no held group when none waits, so the field is left out", () => {
    const file = publish(collected(REPOS, DAYS), config(), undefined, {
      published: [{ label: "Client", fingerprint: "00000000000000b2" }],
      held: new Set(),
    });
    expect("heldGroups" in file).toBe(false);
  });

  test("the leak test stops a held group the rule doesn't hold", () => {
    const input = collected(REPOS, DAYS);
    const held = publish(input, config(), undefined, { published: [], held: new Set(["Client"]) });
    // Studio has an active public repo, so the rule never holds it; naming it would claim what isn't so.
    expect(checkShape(input, config(), { ...held, heldGroups: ["Studio", "Client"] }).map((v) => v.rule)).toEqual([
      "held-group-not-held",
    ]);
    // Client approved on this run publishes, so it may not be named as held either.
    const onThisRun = { approved: [], approve: true, fingerprint };
    expect(checkShape(input, config(), held, "tallied.json", onThisRun).map((v) => v.rule)).toEqual([
      "held-group-not-held",
    ]);
  });

  test("names held groups in tallied.yml's order, whatever order the gate gave them in", () => {
    const quiet = [day("2026-11-02", ID.pub, 0), day("2026-11-02", ID.p1, 2), day("2026-11-03", ID.p2, 3)];
    const file = publish(collected(REPOS, quiet), config(), undefined, {
      published: [],
      held: new Set(["Client", "Studio"]),
    });
    expect(file.heldGroups).toEqual(["Studio", "Client"]);
  });

  test("published once approved, with its fingerprint and never its ID", () => {
    const file = publish(collected(REPOS, DAYS), config(), undefined, {
      published: [{ label: "Client", fingerprint: "00000000000000b2" }],
      held: new Set(),
    });
    expect(file.days.some((row) => row.group === "Client")).toBe(true);
    expect(file.settings.privateGroups).toEqual([{ label: "Client", fingerprint: "00000000000000b2" }]);
    expect(JSON.stringify(file)).not.toContain(ID.p2);
  });

  test("the leak test stops its rows when the settings don't record it as approved", () => {
    const input = collected(REPOS, DAYS);
    const file = publish(input, config());
    expect(checkShape(input, config(), file)).toEqual([{ rule: "private-group-not-approved", path: "tallied.json" }]);
    const approved = publish(input, config(), undefined, {
      published: [{ label: "Client", fingerprint: "00000000000000b2" }],
      held: new Set(),
    });
    // The file's own record doesn't count: only the run's approval, or the baseline's with the same fingerprint, does.
    expect(checkShape(input, config(), approved).map((v) => v.rule)).toEqual(["private-group-not-approved"]);
    const onThisRun = { approved: [], approve: true, fingerprint };
    expect(checkShape(input, config(), approved, "tallied.json", onThisRun)).toEqual([]);
    const before = { approved: [{ label: "Client", fingerprint: "00000000000000b2" }], approve: false, fingerprint };
    expect(checkShape(input, config(), approved, "tallied.json", before)).toEqual([]);
    // Approved before for another repo, or without the key, it may not publish.
    const otherRepo = { ...before, approved: [{ label: "Client", fingerprint: "00000000000000ff" }] };
    expect(checkShape(input, config(), approved, "tallied.json", otherRepo)).toHaveLength(1);
    expect(
      checkShape(input, config(), approved, "tallied.json", { ...onThisRun, fingerprint: undefined }),
    ).toHaveLength(1);
  });

  test("the leak test stops a record the run couldn't have made, even with no rows", () => {
    const input = collected(REPOS, DAYS);
    const forged = publish(input, config(), undefined, {
      published: [{ label: "Client", fingerprint: "0000000000000bad" }],
      held: new Set(["Client"]),
    });
    const onThisRun = { approved: [], approve: true, fingerprint };
    // Client is approved on this run, so naming it as held is stopped too.
    expect(checkShape(input, config(), forged, "tallied.json", onThisRun).map((v) => v.rule)).toEqual([
      "private-group-not-approved",
      "held-group-not-held",
    ]);
  });

  test("the leak test's own copy leaves out what the gate does, and stops an anonymous row below everything", () => {
    const input = collected(REPOS, DAYS);
    const named = config({ named: { repos: [ID.p2] } });
    expect(checkShape(input, named, publish(input, named))).toEqual([]);
    const row = (show: string) => config({ private: { anonymousRows: [{ id: ID.p2, number: 1, show }] } });
    expect(checkShape(input, row("everything"), publish(input, row("everything")))).toEqual([]);
    expect(checkShape(input, row("lines"), publish(input, row("lines"))).map((v) => v.rule)).toContain(
      "private-group-not-approved",
    );
  });
});
