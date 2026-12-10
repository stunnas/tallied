// `bun run release`: releases the Tallied Action from `main`, after a fix or a feature merges. It works out the next
// version from the commits since GitHub's latest release tag (release-plan.ts), and releases only when every check in
// releaseProblems passes: this is `main`, clean, and the same commit as GitHub's `main`; CHANGELOG.md has a section for
// that version, which the merged PR wrote; CI passed on this exact commit's push to `main` (CI also checks the Action's
// bundle is what its source builds); and the tag isn't on GitHub yet.
//
// With --push it then makes the annotated tag, pushes it as a new tag only (no force, so GitHub refuses one that
// exists), and makes the GitHub Release page from the changelog section, marked a pre-release below 1.0. The repo's
// release-tags ruleset lets only an admin create a `v*` tag, so this runs from the owner's login; it never moves or
// deletes a tag. The pins that follow are PRs of their own, reviewed as any change; it prints what to pin.
//
// Without --push it reads git and GitHub (fetching `main` and the tags) but tags and pushes nothing. `--page vX.Y.Z`
// instead makes a missing Release page for a tag that's already on GitHub, from its changelog section (with --push).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { $, type ShellExpression } from "bun";
import {
  changelogSection,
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
const read = (path: string) => readFileSync(`${ROOT}/${path}`, "utf8");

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
    const command = strings.reduce((text, part, i) => text + part + (i < values.length ? String(values[i]) : ""), "");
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
  const ciRun =
    await run`gh run list --workflow ci.yml --event push --branch main --commit ${head} --limit 1 --json status,conclusion,url --jq ${".[0]"}`;
  const ci = ciRun === "" ? undefined : (JSON.parse(ciRun) as { status: string; conclusion: string; url: string });
  const problems = releaseProblems({
    branch: await run`git branch --show-current`,
    dirty: (await run`git status --porcelain`) !== "",
    head,
    originHead: await run`git rev-parse origin/main`,
    tag,
    tagExists: tags.includes(tag),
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
  await run`git tag -a ${tag} ${head} -m ${`${tag}\n\n${notes}`}`;
  await run`git push --quiet origin ${`refs/tags/${tag}`}`;
  console.log(`Pushed ${tag}, an annotated ${await run`git cat-file -t ${tag}`} on ${head}.`);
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
