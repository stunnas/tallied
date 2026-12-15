import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { DEFAULTS } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import {
  changelogSection,
  ciRunOf,
  isPrerelease,
  latestTag,
  localTagOf,
  nextVersion,
  pageState,
  parseArgs,
  parseTag,
  pinProblems,
  pinsIn,
  type ReleaseState,
  releaseProblems,
  releaseTagsRuleset,
  remoteTags,
  rulesetSummary,
  TEMPLATE_WORKFLOWS,
  tagEvidence,
  tagOf,
  templatePinProblems,
} from "./release-plan.ts";

const RUN_URL = "https://github.com/stunnas/tallied/actions/runs/1";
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
    // Not a Conventional Commits subject, so not counted: no space after the colon, or a revert's own wording.
    expect(nextVersion(current, ["feat:x", 'Revert "feat: y"'])).toBeUndefined();
  });

  test("anything breaking raises the minor below 1.0, and the major from 1.0", () => {
    expect(nextVersion(v(0, 6, 0), ["fix(core)!: change the data file"])).toEqual(v(0, 7, 0));
    expect(nextVersion(v(1, 2, 3), ["feat!: e"])).toEqual(v(2, 0, 0));
    expect(nextVersion(v(1, 2, 3), ["feat: e"])).toEqual(v(1, 3, 0));
    // A breaking change releases whatever its type: the subject's own `!` says it changes something users rely on.
    expect(nextVersion(v(0, 6, 0), ["docs!: rename a setting"])).toEqual(v(0, 7, 0));
  });

  test("a release below 1.0 is a pre-release on GitHub", () => {
    expect(isPrerelease("v0.6.1")).toBe(true);
    expect(isPrerelease("v1.0.0")).toBe(false);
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

  test("the repo's own changelog has a section for every release tag up to v0.6.0", () => {
    const own = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
    const tags = ["v0.1.0", "v0.2.0", "v0.3.0", "v0.4.0", "v0.4.1", "v0.5.0", "v0.5.1", "v0.5.2", "v0.5.3", "v0.5.4"];
    for (const tag of [...tags, "v0.6.0"]) {
      expect([tag, changelogSection(own, tag) !== undefined]).toEqual([tag, true]);
    }
  });

  test("reads a changelog with CRLF line ends, and headings with stray spaces", () => {
    expect(changelogSection("## v0.6.1\r\n\r\n- A fix\r\n## v0.6.0\r\n- B\r\n", "v0.6.1")).toBe("- A fix");
    expect(changelogSection("## v0.6.1  \n- A fix\n ## v0.6.0\n- B\n", "v0.6.1")).toBe("- A fix");
  });
});

describe("commits that aren't the Action's", () => {
  test("a feature or fix scoped to the setup command releases nothing; other scopes still do", () => {
    const current = { major: 0, minor: 8, patch: 0 };
    expect(
      nextVersion(current, ["feat(create-tallied): a", "fix(create-tallied): b", "feat(create-tallied)!: c"]),
    ).toBeUndefined();
    expect(nextVersion(current, ["feat(create-tallied): a", "fix(action): b"])).toEqual({
      major: 0,
      minor: 8,
      patch: 1,
    });
    expect(nextVersion(current, ["feat(create-tallied-extra): a"])).toEqual({ major: 0, minor: 9, patch: 0 });
  });
});

describe("the template's pins of the Action", () => {
  const SHA = "8919080ce7b28900bf4d13915e7becf53a61b3ef";
  const OLD = "11efde3b31a33f15203921cf551dc3e913ad05f1";
  const workflow = (a: string, b: string) =>
    `jobs:\n  read:\n    steps:\n      - uses: stunnas/tallied@${a}\n  write:\n    steps:\n      - uses: stunnas/tallied@${b}\n`;

  test("finds each pin with its line, commit and named version", () => {
    expect(pinsIn(workflow(`${SHA} # v0.6.0`, `${SHA} # v0.6.0`))).toEqual([
      { line: 4, ref: SHA, tag: "v0.6.0" },
      { line: 7, ref: SHA, tag: "v0.6.0" },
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

  test("counts a step pinned by tag, branch or short SHA as a problem, not as no pin", () => {
    const expected = { tag: "v0.6.0", sha: SHA };
    expect(pinProblems(workflow(`${SHA} # v0.6.0`, "v0.6.0"), expected)).toEqual([
      "line 7 uses @v0.6.0, not a commit's full SHA",
      "line 7's comment names no version, not v0.6.0",
    ]);
    expect(pinsIn(workflow("main", "8919080 # v0.6.0")).map((pin) => pin.ref)).toEqual(["main", "8919080"]);
    // Quoted, as YAML allows, with either quote.
    expect(pinsIn(`      - uses: "stunnas/tallied@${SHA}" # v0.6.0\n`)).toEqual([{ line: 1, ref: SHA, tag: "v0.6.0" }]);
    expect(pinsIn(`      - uses: 'stunnas/tallied@${SHA}' # v0.6.0\n`)).toEqual([{ line: 1, ref: SHA, tag: "v0.6.0" }]);
  });

  test("the repo's template pins one commit and one version at every step of every workflow", () => {
    const pins = TEMPLATE_WORKFLOWS.flatMap((name) =>
      pinsIn(readFileSync(new URL(`../../../template/.github/workflows/${name}`, import.meta.url), "utf8")),
    );
    // due, read and write in tallied.yml, and check in freshness.yml.
    expect(pins).toHaveLength(4);
    expect(new Set(pins.map((pin) => `${pin.ref} ${pin.tag}`)).size).toBe(1);
  });

  test("names each template workflow's problems by its file, and says when one has no pin", () => {
    const expected = { tag: "v0.6.0", sha: SHA };
    const files: Record<string, string> = {
      "tallied.yml": workflow(`${SHA} # v0.6.0`, `${SHA} # v0.6.0`),
      "freshness.yml": `      - uses: stunnas/tallied@${OLD} # v0.5.4\n`,
    };
    expect(templatePinProblems((name) => files[name] ?? "", expected)).toEqual([
      "freshness.yml line 1 pins 11efde3, not v0.6.0's 8919080",
      "freshness.yml line 1's comment names v0.5.4, not v0.6.0",
    ]);
    files["freshness.yml"] = "jobs: {}\n";
    expect(templatePinProblems((name) => files[name] ?? "", expected)).toEqual([
      "freshness.yml no pin of stunnas/tallied",
    ]);
    files["freshness.yml"] = files["tallied.yml"] ?? "";
    expect(templatePinProblems((name) => files[name] ?? "", expected)).toEqual([]);
  });

  test("the daily workflow's keepalive re-enables every template workflow, and no other workflow has one", () => {
    const dir = new URL("../../../template/.github/workflows/", import.meta.url);
    const enabled = (name: string) =>
      [...readFileSync(new URL(name, dir), "utf8").matchAll(/actions\/workflows\/([^/\s"]+)\/enable/g)].map(
        (m) => m[1],
      );
    const names = readdirSync(dir).sort();
    expect(new Set(enabled("tallied.yml"))).toEqual(new Set(names));
    for (const name of names.filter((name) => name !== "tallied.yml")) expect(enabled(name)).toEqual([]);
  });

  test("an hourly workflow publishes only after due: every job with a secret or write access waits on it", () => {
    type Job = {
      needs?: string | string[];
      if?: string;
      environment?: unknown;
      permissions?: Record<string, string> | string;
      steps?: unknown[];
    };
    const workflow = Bun.YAML.parse(
      readFileSync(new URL("../../../template/.github/workflows/tallied.yml", import.meta.url), "utf8"),
    ) as { on: { schedule?: { cron: string }[] }; jobs: Record<string, Job> };
    const hourly = (workflow.on.schedule ?? []).some(({ cron }) => cron.split(" ")[1] === "*");
    expect(hourly).toBe(true);
    const { due, ...rest } = workflow.jobs;
    // due reads tallied.yml and the site with the workflow's own token, and holds nothing else.
    expect(due?.environment).toBeUndefined();
    expect(due?.permissions).toEqual({ contents: "read", pages: "read" });
    expect(JSON.stringify(due)).not.toContain("secrets.");
    const needsOf = (job: Job) => (job.needs === undefined ? [] : [job.needs].flat());
    const gated = (name: string): boolean => {
      const job = rest[name];
      if (job === undefined) return false;
      // No job's condition may let it run past a skipped or failed job it needs: no status function that overrides
      // the implicit success() (always(), failure(), cancelled()), and no ||.
      const condition = job.if ?? "";
      if (/\b(?:always|failure|cancelled)\(\)|\|\|/.test(condition)) return false;
      if (needsOf(job).includes("due") && condition.includes("needs.due.outputs.due == 'true'")) return true;
      // A job that only follows gated jobs is skipped with them.
      return needsOf(job).length > 0 && needsOf(job).every(gated);
    };
    for (const [name, job] of Object.entries(rest)) {
      const holds =
        job.environment !== undefined ||
        JSON.stringify(job).includes("secrets.") ||
        job.permissions === "write-all" ||
        (typeof job.permissions === "object" && Object.values(job.permissions).includes("write"));
      if (holds) expect([name, gated(name)]).toEqual([name, true]);
    }
  });

  test("the template's commented schedule names the default hour, and uncommented, the run reads its hour", () => {
    const text = readFileSync(new URL("../../../template/tallied.yml", import.meta.url), "utf8");
    const example = /^# schedule:\n# {3}hour: (\d+)$/m;
    expect(Number(example.exec(text)?.[1])).toBe(DEFAULTS.scheduleHour);
    // Another hour than the default, so an hour that was read can't pass for one that was ignored.
    const read = readConfig(text.replace(example, "schedule:\n  hour: 7"));
    expect(read.ok && read.value.scheduleHour).toBe(7);
  });

  test("lists every template workflow that pins the Action", () => {
    const dir = new URL("../../../template/.github/workflows/", import.meta.url);
    const pinning = readdirSync(dir).filter((name) => pinsIn(readFileSync(new URL(name, dir), "utf8")).length > 0);
    expect(pinning.sort()).toEqual([...TEMPLATE_WORKFLOWS].sort());
  });
});

describe("the command's arguments", () => {
  test("takes --push and --page with a release tag", () => {
    expect(parseArgs([])).toEqual({ ok: true, push: false, page: undefined });
    expect(parseArgs(["--push"])).toEqual({ ok: true, push: true, page: undefined });
    expect(parseArgs(["--page", "v0.5.4", "--push"])).toEqual({ ok: true, push: true, page: "v0.5.4" });
  });

  test("refuses --page without a tag, so a forgotten tag never becomes a full release, and any other argument", () => {
    const problem = (argv: string[]) => {
      const args = parseArgs(argv);
      return args.ok ? "" : args.problem;
    };
    for (const argv of [["--page"], ["--push", "--page"], ["--page", "--push"], ["--page", "latest"]]) {
      expect([argv, problem(argv)]).toEqual([argv, "--page needs a release tag after it, such as --page v0.5.4"]);
    }
    expect(problem(["--psuh"])).toBe("unknown argument --psuh: use --push and --page vX.Y.Z");
  });
});

describe("whether a release may go ahead", () => {
  const ready: ReleaseState = {
    branch: "main",
    dirty: false,
    head: "a".repeat(40),
    originHead: "a".repeat(40),
    tag: "v0.6.1",
    tagExists: false,
    localTag: undefined,
    notes: "### Fixed\n\n- A fix",
    ci: { status: "completed", conclusion: "success", url: RUN_URL },
  };

  test("goes ahead only when every check passes", () => {
    expect(releaseProblems(ready)).toEqual([]);
  });

  test("names each check that doesn't pass", () => {
    expect(
      releaseProblems({
        ...ready,
        branch: "feat/x",
        dirty: true,
        originHead: "b".repeat(40),
        notes: undefined,
        tagExists: true,
        ci: { status: "completed", conclusion: "failure", url: RUN_URL },
      }),
    ).toEqual([
      "this is feat/x, not main",
      "the working tree has changes",
      "main isn't the same commit as GitHub's main",
      "CHANGELOG.md has no section for v0.6.1",
      "v0.6.1 already exists on GitHub",
      "CI on aaaaaaa is completed failure, not a pass",
    ]);
    expect(releaseProblems({ ...ready, branch: "" })).toEqual(["this is a detached HEAD, not main"]);
  });

  test("counts CI that's still running, or hasn't run, as no pass", () => {
    expect(releaseProblems({ ...ready, ci: { status: "in_progress", conclusion: "", url: RUN_URL } })).toEqual([
      "CI on aaaaaaa is in_progress, not a pass",
    ]);
    expect(releaseProblems({ ...ready, ci: undefined })).toEqual(["CI hasn't run on aaaaaaa's push to main"]);
  });

  test("goes ahead with an annotated tag left on this machine on the same commit, and stops on any other", () => {
    expect(
      releaseProblems({ ...ready, localTag: localTagOf(`tag ${"d".repeat(40)} commit ${"a".repeat(40)}`) }),
    ).toEqual([]);
    expect(
      releaseProblems({ ...ready, localTag: localTagOf(`tag ${"d".repeat(40)} commit ${"c".repeat(40)}`) }),
    ).toEqual([
      "a v0.6.1 on this machine is an annotated tag on ccccccc, not an annotated tag on aaaaaaa: remove it with git tag -d v0.6.1",
    ]);
    // A lightweight tag, even on the right commit, isn't the annotated tag a release is.
    expect(releaseProblems({ ...ready, localTag: localTagOf(`commit ${"a".repeat(40)}`) })).toEqual([
      "a v0.6.1 on this machine is a lightweight tag on aaaaaaa, not an annotated tag on aaaaaaa: remove it with git tag -d v0.6.1",
    ]);
    // A tag of a tag isn't on a commit at all.
    expect(releaseProblems({ ...ready, localTag: localTagOf(`tag ${"d".repeat(40)} tag ${"e".repeat(40)}`) })).toEqual([
      "a v0.6.1 on this machine is a tag that isn't on a commit, not an annotated tag on aaaaaaa: remove it with git tag -d v0.6.1",
    ]);
  });
});

describe("GitHub's tags", () => {
  test("reads only release tags from git ls-remote", () => {
    const out = [
      "1111\trefs/tags/v0.5.4",
      "2222\trefs/tags/v0.6.0",
      "3333\trefs/tags/create-tallied-v0.1.0",
      "4444\trefs/heads/main",
      "",
    ].join("\n");
    expect(remoteTags(out)).toEqual(["v0.5.4", "v0.6.0"]);
  });
});

describe("a CI run from gh", () => {
  test("reads a run, a running one included, and counts an empty answer, null or anything else as none", () => {
    expect(ciRunOf(JSON.stringify({ status: "completed", conclusion: "success", url: RUN_URL }))).toEqual({
      status: "completed",
      conclusion: "success",
      url: RUN_URL,
    });
    // A run still going has no conclusion yet: "" or null, depending on gh.
    for (const conclusion of ["", null]) {
      expect(ciRunOf(JSON.stringify({ status: "in_progress", conclusion, url: RUN_URL }))).toEqual({
        status: "in_progress",
        conclusion: "",
        url: RUN_URL,
      });
    }
    for (const text of ["", "\n", "null", "[]", "{}", "not json", '{"status":1}']) {
      expect([text, ciRunOf(text)]).toEqual([text, undefined]);
    }
  });
});

describe("a tag on this machine", () => {
  const SHA = "8919080ce7b28900bf4d13915e7becf53a61b3ef";

  test("reads git for-each-ref: annotated, lightweight, a tag of a tag, or none", () => {
    const TAG_SHA = "428d331dea2ab00e2e3a03b2bdf764d7741b73d4";
    expect(localTagOf(`tag ${TAG_SHA} commit ${SHA}\n`)).toEqual({ kind: "annotated", commit: SHA });
    // git leaves the peeled fields empty for a lightweight tag.
    expect(localTagOf(`commit ${SHA}  \n`)).toEqual({ kind: "lightweight", commit: SHA });
    expect(localTagOf(`tag ${TAG_SHA} tag ${SHA}`)).toEqual({ kind: "other", commit: "" });
    expect(localTagOf("")).toBeUndefined();
  });
});

describe("a Release page", () => {
  test("counts only gh's own not-found as missing, and any other failure as unknown", () => {
    expect(pageState(0, "")).toBe("exists");
    expect(pageState(1, "release not found\n")).toBe("missing");
    expect(pageState(4, "To get started with GitHub CLI, please run:  gh auth login")).toBe("unknown");
    expect(pageState(1, "error connecting to api.github.com")).toBe("unknown");
    expect(pageState(1, "")).toBe("unknown");
  });
});

describe("the tag and the ruleset on GitHub", () => {
  const HEAD = "8919080ce7b28900bf4d13915e7becf53a61b3ef";
  const TAG = "428d331dea2ab00e2e3a03b2bdf764d7741b73d4";
  const ref = (type: string, sha: string) => JSON.stringify({ ref: "refs/tags/v0.6.0", object: { type, sha } });

  test("is evidence only for an annotated tag on the released commit", () => {
    expect(tagEvidence("v0.6.0", ref("tag", TAG), ref("commit", HEAD), HEAD)).toEqual({
      ok: true,
      line: `On GitHub, v0.6.0 is an annotated tag 428d331d on commit ${HEAD}`,
    });
    expect(tagEvidence("v0.6.0", ref("commit", HEAD), undefined, HEAD)).toEqual({
      ok: false,
      line: "On GitHub, v0.6.0 is a lightweight tag on 8919080, not an annotated one",
    });
    expect(tagEvidence("v0.6.0", ref("tag", TAG), ref("commit", "f".repeat(40)), HEAD)).toEqual({
      ok: false,
      line: "On GitHub, v0.6.0 is an annotated tag 428d331d on commit fffffff, not the released commit 8919080",
    });
    expect(tagEvidence("v0.6.0", ref("tag", TAG), ref("tag", HEAD), HEAD)).toEqual({
      ok: false,
      line: "On GitHub, v0.6.0 is an annotated tag 428d331d on tag 8919080, not the released commit 8919080",
    });
    expect(tagEvidence("v0.6.0", ref("tag", TAG), undefined, HEAD)).toEqual({
      ok: false,
      line: "On GitHub, v0.6.0 is an annotated tag 428d331d on nothing GitHub would show, not the released commit 8919080",
    });
    expect(tagEvidence("v0.6.0", "{}", undefined, HEAD)).toEqual({ ok: false, line: "GitHub gave no v0.6.0" });
  });

  test("finds the release-tags ruleset by name, and sums it up", () => {
    expect(
      releaseTagsRuleset(
        JSON.stringify([
          { id: 1, name: "main protection" },
          { id: 28721873, name: "release tags" },
        ]),
      ),
    ).toBe(28721873);
    expect(releaseTagsRuleset(JSON.stringify([{ id: 1, name: "main protection" }]))).toBeUndefined();
    expect(releaseTagsRuleset("not json")).toBeUndefined();
    expect(releaseTagsRuleset('{"message":"Not Found"}')).toBeUndefined();
    const ruleset = {
      id: 28721873,
      name: "release tags",
      enforcement: "active",
      conditions: { ref_name: { include: ["refs/tags/v*"], exclude: [] } },
      rules: [{ type: "creation" }, { type: "update" }, { type: "deletion" }, { type: "non_fast_forward" }],
      bypass_actors: [{ actor_type: "RepositoryRole", actor_id: 5, bypass_mode: "always" }],
    };
    expect(rulesetSummary(JSON.stringify(ruleset))).toBe(
      'Ruleset 28721873 "release tags": active; include refs/tags/v*, exclude nothing; rules creation, update, deletion, non_fast_forward; bypass RepositoryRole 5',
    );
    // Nothing covered, blocked or let through says so, and a bypass with no id gives just its type.
    expect(
      rulesetSummary(
        JSON.stringify({
          id: 1,
          name: "release tags",
          enforcement: "evaluate",
          bypass_actors: [{ actor_type: "OrganizationAdmin", actor_id: null }],
        }),
      ),
    ).toBe(
      'Ruleset 1 "release tags": evaluate; include nothing, exclude nothing; rules none; bypass OrganizationAdmin',
    );
    expect(rulesetSummary(JSON.stringify({ id: 2, name: "x", enforcement: "active" }))).toContain("bypass nobody");
    expect(() => rulesetSummary('{"message":"Not Found"}')).toThrow("GitHub's answer isn't a ruleset");
    expect(() => rulesetSummary("null")).toThrow("GitHub's answer isn't a ruleset");
  });
});
