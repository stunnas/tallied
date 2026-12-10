import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { changelogSection, latestTag, nextVersion, parseTag, pinProblems, pinsIn, tagOf } from "./release-plan.ts";

const v = (major: number, minor: number, patch: number) => ({ major, minor, patch });

describe("release versions", () => {
  test("reads only plain v-numbered tags", () => {
    expect(parseTag("v0.6.0")).toEqual(v(0, 6, 0));
    expect(parseTag("v12.0.31")).toEqual(v(12, 0, 31));
    for (const tag of ["0.6.0", "v0.6", "v0.6.0-rc.1", "v01.2.3", "create-tallied-v0.1.0", "latest"]) {
      expect([tag, parseTag(tag)]).toEqual([tag, undefined]);
    }
    expect(tagOf(v(0, 6, 1))).toBe("v0.6.1");
  });

  test("finds the highest release tag by number, not by text", () => {
    expect(latestTag(["v0.5.4", "v0.10.0", "v0.9.9", "create-tallied-v9.0.0", "nightly"])).toBe("v0.10.0");
    expect(latestTag(["nightly"])).toBeUndefined();
  });

  test("a feature raises the minor, a fix the patch, and nothing else releases", () => {
    const current = v(0, 6, 0);
    expect(nextVersion(current, ["fix(core): count x (#97)", "docs: say y"])).toEqual(v(0, 6, 1));
    expect(nextVersion(current, ["fix: a", "feat(dashboard): b (#98)"])).toEqual(v(0, 7, 0));
    expect(nextVersion(v(0, 6, 3), ["feat: c"])).toEqual(v(0, 7, 0));
    expect(nextVersion(current, ["docs(readme): d", "chore(template): e", "test: f", "Merge branch 'main'"])).toBe(
      undefined,
    );
    expect(nextVersion(current, [])).toBeUndefined();
  });

  test("anything breaking raises the minor below 1.0, and the major from 1.0", () => {
    expect(nextVersion(v(0, 6, 0), ["fix(core)!: change the data file"])).toEqual(v(0, 7, 0));
    expect(nextVersion(v(1, 2, 3), ["feat!: e"])).toEqual(v(2, 0, 0));
    expect(nextVersion(v(1, 2, 3), ["feat: e"])).toEqual(v(1, 3, 0));
  });
});

describe("the changelog", () => {
  const changelog = "# Changelog\n\nIntro.\n\n## v0.6.1\n\n### Fixed\n\n- A fix\n\n## v0.6.0\n\n### Added\n\n- B\n";

  test("gives a version's section, up to the next version", () => {
    expect(changelogSection(changelog, "v0.6.1")).toBe("### Fixed\n\n- A fix");
    expect(changelogSection(changelog, "v0.6.0")).toBe("### Added\n\n- B");
  });

  test("has nothing for a version it doesn't list, or lists with nothing under it", () => {
    expect(changelogSection(changelog, "v0.7.0")).toBeUndefined();
    expect(changelogSection("## v0.7.0\n\n## v0.6.0\n- B\n", "v0.7.0")).toBeUndefined();
    // A heading that only starts with the version isn't it.
    expect(changelogSection("## v0.6.10\n- C\n", "v0.6.1")).toBeUndefined();
  });

  test("the repo's own changelog has a section for every release tag up to now", () => {
    const own = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
    for (const tag of ["v0.1.0", "v0.4.1", "v0.5.4", "v0.6.0"]) {
      expect([tag, changelogSection(own, tag) !== undefined]).toEqual([tag, true]);
    }
  });
});

describe("the template's pins of the Action", () => {
  const SHA = "8919080ce7b28900bf4d13915e7becf53a61b3ef";
  const OLD = "11efde3b31a33f15203921cf551dc3e913ad05f1";
  const workflow = (a: string, b: string) =>
    `jobs:\n  read:\n    steps:\n      - uses: stunnas/tallied@${a}\n  write:\n    steps:\n      - uses: stunnas/tallied@${b}\n`;

  test("finds each pin with its line, commit and named version", () => {
    expect(pinsIn(workflow(`${SHA} # v0.6.0`, `${SHA} # v0.6.0`))).toEqual([
      { line: 4, sha: SHA, tag: "v0.6.0" },
      { line: 7, sha: SHA, tag: "v0.6.0" },
    ]);
  });

  test("says which pin names another commit or version, and when there's none", () => {
    const expected = { tag: "v0.6.0", sha: SHA };
    expect(pinProblems(workflow(`${SHA} # v0.6.0`, `${SHA} # v0.6.0`), expected)).toEqual([]);
    expect(pinProblems(workflow(`${SHA} # v0.6.0`, `${OLD} # v0.5.4`), expected)).toEqual([
      "line 7 pins 11efde3, not v0.6.0's 8919080",
      "line 7's comment names v0.5.4, not v0.6.0",
    ]);
    expect(pinProblems(workflow(SHA, `${SHA} # v0.6.0`), expected)).toEqual([
      "line 4's comment names no version, not v0.6.0",
    ]);
    expect(pinProblems("jobs: {}\n", expected)).toEqual(["no pin of stunnas/tallied"]);
  });

  test("the repo's template pins one commit and one version at both steps", () => {
    const template = readFileSync(new URL("../../../template/.github/workflows/tallied.yml", import.meta.url), "utf8");
    const pins = pinsIn(template);
    expect(pins).toHaveLength(2);
    expect(new Set(pins.map((pin) => `${pin.sha} ${pin.tag}`)).size).toBe(1);
  });
});
