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
const SITE: DataFileRepo = { key: "r1", kind: "public", name: "octo-cat/site" };

/** The last publish: the site by name and the anonymous repo as Private project 2. */
const last: LastPublish = { repos: [SITE, ANON], anonymousRows: [ROW] };

function run(anonPrivate: boolean, sitePrivate: { private: boolean; privateOnGitHub?: boolean }, from = last) {
  const repos = [
    { ...repo(ID.pub, "octo-cat/site", sitePrivate.private, ["Studio"]), ...sitePrivate },
    repo(ID.anon, "octo-cat/anon-app", anonPrivate, ["Studio"]),
  ];
  const c = collected(repos, [day(D, ID.pub, 1), day(D, ID.anon, 2)]);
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
    // The row's node ID stays in the approved settings, as tallied.yml lists it, but never beside the name.
    expect(JSON.stringify(file.visibility)).not.toContain(ID.anon);
    expect(file.repos.map((r) => r.name)).toEqual(["octo-cat/anon-app", "octo-cat/site"]);
    expect(readDataFile(JSON.stringify(file)).ok).toBe(true);
    expect(leaks(c, file)).toEqual([]);
  });

  test("a row the last publish didn't show as anonymous isn't listed, though its settings had it", () => {
    expect(run(false, { private: false }, { repos: [SITE], anonymousRows: [ROW] }).file).not.toHaveProperty(
      "visibility",
    );
  });

  test("a repo the last publish showed by name and GitHub now says is private is counted, never named", () => {
    const { c, file } = run(true, { private: true, privateOnGitHub: true });
    expect(file.visibility).toEqual({ madePublic: [], madePrivate: 1 });
    const text = JSON.stringify(file);
    expect(text).not.toContain("octo-cat/site");
    expect(leaks(c, file)).toEqual([]);
  });

  test("names are compared without case, and a source that doesn't say falls back to the run's own flag", () => {
    const upper: LastPublish = { repos: [{ ...SITE, name: "Octo-Cat/Site" }, ANON], anonymousRows: [ROW] };
    expect(run(true, { private: true }, upper).file.visibility).toEqual({ madePublic: [], madePrivate: 1 });
  });

  test("a public repo held back because its owner isn't shown isn't counted as made private", () => {
    expect(run(true, { private: true, privateOnGitHub: false }).file).not.toHaveProperty("visibility");
  });
});
