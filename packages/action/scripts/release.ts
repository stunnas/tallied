// `bun run release`: releases the Tallied Action from `main`, after a fix or a feature merges. It works out the next
// version from the commits since GitHub's latest release tag (release-plan.ts), and releases only when every check in
// releaseProblems passes: this is `main`, clean, and the same commit as GitHub's `main`; CHANGELOG.md has a section for
// that version, which the merged PR wrote; CI passed on this exact commit's push to `main` (CI also checks the Action's
// bundle is what its source builds); and the tag isn't on GitHub yet.
//
// With --push it then makes the annotated tag (or uses one a push that failed left on `head`), pushes it as a new tag
// only (no force, so git refuses to replace a tag already on GitHub), and makes the GitHub Release page from the
// changelog section, marked a pre-release below 1.0, then prints the evidence a pin PR needs. The repo's
// release-tags ruleset lets only an admin create a `v*` tag, so this runs from the owner's login; it never moves or
// deletes a tag. The pins that follow are PRs of their own, reviewed as any change; it prints what to pin.
//
// Without --push it reads git and GitHub (fetching `main` and the latest release tag, and listing GitHub's tags) but
// tags and pushes nothing. `--page vX.Y.Z`
// instead makes a missing Release page for a tag that's already on GitHub, from its changelog section (with --push).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { $, type ShellExpression } from "bun";
import {
  changelogSection,
  ciRunOf,
  isPrerelease,
  latestTag,
  nextVersion,
  parseArgs,
  parseTag,
  pinProblems,
  releaseProblems,
  remoteTags,
  tagOf,
} from "./release-plan.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

/**
 * Output of a command run in the repo, trimmed. A failing command throws with the command and its own error output,
 * not just its exit code.
 */
async function run(strings: TemplateStringsArray, ...values: ShellExpression[]): Promise<string> {
  try {
    return (
      await $(strings, ...values)
        .cwd(ROOT)
        .quiet()
        .text()
    ).trim();
  } catch (error) {
    if (!(error instanceof $.ShellError)) throw error;
    // Long values (a release's notes) are cut short, so the error names the command rather than repeating them.
    const shown = (value: ShellExpression) => {
      const text = String(value);
      return text.length > 60 ? `${text.slice(0, 57)}...` : text;
    };
    const command = strings.reduce(
      (text, part, i) => text + part + (i < values.length ? shown(values[i] as ShellExpression) : ""),
      "",
    );
    throw new Error(`\`${command.trim()}\` failed (${error.exitCode}): ${error.stderr.toString().trim()}`);
  }
}

/** The release tags on GitHub, which are what count: a tag only on this machine was never released. */
const githubTags = async () => remoteTags(await run`git ls-remote --tags --refs origin ${"refs/tags/v*"}`);

async function release(push: boolean): Promise<void> {
  await run`git fetch --quiet origin main`;
  const tags = await githubTags();
  const last = latestTag(tags);
  const current = last === undefined ? undefined : parseTag(last);
  if (last === undefined || current === undefined) throw new Error("no release tag on GitHub to count from");
  await run`git fetch --quiet origin ${`refs/tags/${last}:refs/tags/${last}`}`;
  const head = await run`git rev-parse HEAD`;
  const subjects = (await run`git log --format=%s ${`${last}..HEAD`}`).split("\n").filter((line) => line !== "");
  const next = nextVersion(current, subjects);
  if (next === undefined) {
    console.log(`Nothing to release: no fix or feature since ${last}.`);
    return;
  }
  const tag = tagOf(next);
  const notes = changelogSection(read("CHANGELOG.md"), tag);
  const ci = ciRunOf(
    await run`gh run list --workflow ci.yml --event push --branch main --commit ${head} --limit 1 --json status,conclusion,url --jq ${".[0] // empty"}`,
  );
  const localTag = (await $`git rev-parse -q --verify ${`refs/tags/${tag}^{commit}`}`.cwd(ROOT).quiet().nothrow())
    .text()
    .trim();
  const problems = releaseProblems({
    branch: await run`git branch --show-current`,
    dirty: (await run`git status --porcelain`) !== "",
    head,
    originHead: await run`git rev-parse origin/main`,
    tag,
    tagExists: tags.includes(tag),
    localTag: localTag === "" ? undefined : localTag,
    notes,
    ci,
  });

  // The template should already pin the last release; a pin PR still open is worth a mention, not a stop.
  const lastSha = await run`git rev-list -n 1 ${last}`;
  const template = pinProblems(read("template/.github/workflows/tallied.yml"), { tag: last, sha: lastSha });

  console.log(`${last} → ${tag}, from ${subjects.length} commit(s) on ${head.slice(0, 7)}.`);
  for (const problem of template) console.log(`Note: the template isn't on ${last} yet: ${problem}.`);
  if (problems.length > 0 || notes === undefined) {
    for (const problem of problems) console.error(`Not released: ${problem}.`);
    process.exitCode = 1;
    return;
  }
  console.log(`CI passed: ${ci?.url ?? ""}`);
  if (!push) {
    console.log(`All checks pass. Run again with --push to tag ${tag} and make its Release page.`);
    return;
  }
  if (localTag === "") await run`git tag -a ${tag} ${head} -m ${`${tag}\n\n${notes}`}`;
  await run`git push --quiet origin ${`refs/tags/${tag}`}`;
  await evidence(tag, head);
  try {
    await page(tag, notes);
  } catch (error) {
    console.error(`The tag is on GitHub, but its Release page wasn't made: ${(error as Error).message}`);
    console.error(`Make it with: bun run release --page ${tag} --push`);
    process.exitCode = 1;
    return;
  }
  console.log(`Released ${tag}. Pin it as: stunnas/tallied@${head} # ${tag}`);
  console.log("Next: a pin PR for the template here; each site moves its own pin.");
}

/**
 * Prints what a pin PR shows to pin a release before it's two weeks old: the tag on GitHub (an annotated tag on the
 * released commit) and the release-tags ruleset that guards it.
 */
async function evidence(tag: string, head: string): Promise<void> {
  const ref =
    await run`gh api ${`repos/stunnas/tallied/git/ref/tags/${tag}`} --jq ${'.object.type + " " + .object.sha'}`;
  const [type = "", object = ""] = ref.split(" ");
  const target =
    type === "tag"
      ? await run`gh api ${`repos/stunnas/tallied/git/tags/${object}`} --jq ${'.object.type + " " + .object.sha'}`
      : ref;
  console.log(
    `On GitHub, ${tag} is a ${type} ${object.slice(0, 8)} → ${target}${target.endsWith(head) ? "" : " (not the released commit!)"}.`,
  );
  const ruleset =
    await run`gh api repos/stunnas/tallied/rulesets --jq ${'.[] | select(.name == "release tags") | .id'}`;
  if (ruleset !== "") {
    console.log(
      await run`gh api ${`repos/stunnas/tallied/rulesets/${ruleset}`} --jq ${'"Ruleset (.id) "(.name)": (.enforcement), (.conditions.ref_name.include), rules ([.rules[].type]), bypass ([.bypass_actors[] | "(.actor_type) (.actor_id)"])"'}`,
    );
  }
}

/** Makes the GitHub Release page for a tag on GitHub, from its changelog section. */
async function page(tag: string, notes: string): Promise<void> {
  const flags = isPrerelease(tag) ? ["--prerelease"] : [];
  await run`gh release create ${tag} --verify-tag --title ${tag} --notes ${notes} ${flags}`;
}

async function backfill(tag: string, push: boolean): Promise<void> {
  if (!(await githubTags()).includes(tag)) throw new Error(`${tag} isn't on GitHub`);
  const notes = changelogSection(read("CHANGELOG.md"), tag);
  if (notes === undefined) throw new Error(`CHANGELOG.md has no section for ${tag}`);
  const exists = await $`gh release view ${tag}`.cwd(ROOT).quiet().nothrow();
  if (exists.exitCode === 0) {
    console.log(`${tag} already has a Release page.`);
    return;
  }
  // Only GitHub's own "not found" means there's no page; anything else (signed out, offline) couldn't tell.
  const error = exists.stderr.toString().trim();
  if (!/release not found/i.test(error)) throw new Error(`couldn't tell whether ${tag} has a Release page: ${error}`);
  if (!push) {
    console.log(`${tag} has no Release page. Run again with --push to make it from CHANGELOG.md.`);
    return;
  }
  await page(tag, notes);
  console.log(`Made ${tag}'s Release page.`);
}

const args = parseArgs(process.argv.slice(2));
if (!args.ok) {
  console.error(args.problem);
  process.exitCode = 1;
} else if (args.page === undefined) await release(args.push);
else await backfill(args.page, args.push);
