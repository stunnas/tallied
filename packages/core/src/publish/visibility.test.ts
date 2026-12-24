import { describe, expect, test } from "bun:test";
import type { DataFile, DataFileRepo } from "../schema/data-file.ts";
import { readDataFile } from "../schema/read-data-file.ts";
import type { Collected } from "./collected.ts";
import { leakTest } from "./leak-test.ts";
import { publish } from "./publish.ts";
import { collected, config, day, ID, repo } from "./publish-test-data.ts";
import type { LastPublish } from "./visibility.ts";

const D = "2026-03-02";
const ROW = { id: ID.anon, number: 2 };
const cfg = config({ private: { anonymousRows: [ROW] } });
const ANON: DataFileRepo = { key: "r2", kind: "anonymous", name: "Private project 2" };
const SITE: DataFileRepo = { key: "r1", kind: "public", name: "octo-cat/site", id: ID.pub };

/** The last publish: the site by name, with its ID, and the anonymous repo as Private project 2. */
const last: LastPublish = { repos: [SITE, ANON], anonymousRows: [ROW] };

function run(anonPrivate: boolean, site: { private: boolean; privateOnGitHub?: boolean; id?: string }, from = last) {
  const siteId = site.id ?? ID.pub;
  const repos = [
    { ...repo(siteId, "octo-cat/site", site.private, ["Studio"]), ...site, id: siteId },
    repo(ID.anon, "octo-cat/anon-app", anonPrivate, ["Studio"]),
  ];
  const c = collected(repos, [day(D, siteId, 1), day(D, ID.anon, 2)]);
  const file = publish(c, cfg, from);
  return { c, file };
}

/** The leak test over the file's own text, with no terms beyond what the run gives it. */
const leaks = (c: Collected, file: DataFile) =>
  leakTest({
    collected: c,
    config: cfg,
    dataFile: file,
    files: [{ path: "tallied.json", text: JSON.stringify(file) }],
    terms: { unnamedOwners: [], emails: [], forbidden: [] },
    talliedOwner: "octo-cat",
  });

describe("visibility changes since the last publish", () => {
  test("none without a last publish, or when nothing changed", () => {
    expect(run(true, { private: false }, undefined).file).not.toHaveProperty("visibility");
    expect(run(true, { private: false }).file).not.toHaveProperty("visibility");
  });

  test("an anonymous row's repo made public is listed by its number and its name, and its row is gone", () => {
    const { c, file } = run(false, { private: false });
    expect(file.visibility).toEqual({ madePublic: [{ number: 2, name: "octo-cat/anon-app" }], madePrivate: 0 });
    // The visibility entry carries no ID; the repo's own entry carries it now that it's public, as every public one does.
    expect(JSON.stringify(file.visibility)).not.toContain(ID.anon);
    expect(file.repos.find((r) => r.name === "octo-cat/anon-app")).toMatchObject({ kind: "public", id: ID.anon });
    expect(file.repos.map((r) => r.name)).toEqual(["octo-cat/anon-app", "octo-cat/site"]);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
    expect(leaks(c, file)).toEqual([]);
  });

  test("a row the last publish didn't show as anonymous isn't listed, though its settings had it", () => {
    expect(run(false, { private: false }, { repos: [SITE], anonymousRows: [ROW] }).file).not.toHaveProperty(
      "visibility",
    );
  });

  test("a repo the last publish listed as public, by its ID, that GitHub now says is private is counted, never named", () => {
    const { c, file } = run(true, { private: true, privateOnGitHub: true });
    expect(file.visibility).toEqual({ madePublic: [], madePrivate: 1 });
    const text = JSON.stringify(file);
    expect(text).not.toContain("octo-cat/site");
    expect(text).not.toContain(ID.pub);
    expect(leaks(c, file)).toEqual([]);
  });

  test("a source that doesn't say what GitHub says falls back to the run's own flag", () => {
    expect(run(true, { private: true }).file.visibility).toEqual({ madePublic: [], madePrivate: 1 });
  });

  test("a public repo held back because its owner isn't shown isn't counted as made private", () => {
    expect(run(true, { private: true, privateOnGitHub: false }).file).not.toHaveProperty("visibility");
  });

  test("a last publish listing a name with no ID, or a guessed name, learns nothing about private repos", () => {
    const byName: LastPublish = {
      repos: [{ key: "r1", kind: "public", name: "octo-cat/site" }, ANON],
      anonymousRows: [ROW],
    };
    expect(run(true, { private: true, privateOnGitHub: true }, byName).file).not.toHaveProperty("visibility");
    const guessed: LastPublish = {
      repos: [{ key: "r1", kind: "public", name: "octo-cat/site", id: "R_kgDOguess1" }, ANON],
      anonymousRows: [ROW],
    };
    expect(run(true, { private: true, privateOnGitHub: true }, guessed).file).not.toHaveProperty("visibility");
  });

  test("a public repo deleted and made again as private under its name isn't counted: its ID is new", () => {
    expect(run(true, { private: true, privateOnGitHub: true, id: "R_kgDOremade" }).file).not.toHaveProperty(
      "visibility",
    );
  });

  test("several at once: made public in number order, beside a count of those made private", () => {
    const rows = [
      { id: ID.p2, number: 7 },
      { id: ID.p1, number: 3 },
    ];
    const both = config({ private: { anonymousRows: rows } });
    const before: LastPublish = {
      repos: [
        SITE,
        { key: "r2", kind: "anonymous", name: "Private project 3" },
        { key: "r3", kind: "anonymous", name: "Private project 7" },
      ],
      anonymousRows: rows,
    };
    const now = collected(
      [
        { ...repo(ID.pub, "octo-cat/site", true, ["Studio"]), privateOnGitHub: true },
        repo(ID.p1, "octo-cat/first", false, ["Studio"]),
        repo(ID.p2, "octo-cat/second", false, ["Studio"]),
      ],
      [day(D, ID.pub, 1), day(D, ID.p1, 1), day(D, ID.p2, 1)],
    );
    expect(publish(now, both, before).visibility).toEqual({
      madePublic: [
        { number: 3, name: "octo-cat/first" },
        { number: 7, name: "octo-cat/second" },
      ],
      madePrivate: 1,
    });
  });
});
