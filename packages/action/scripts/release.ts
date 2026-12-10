// `bun run release`: releases the Tallied Action from `main`, after a fix or a feature merges. It works out the next
// version from the commits since the last tag (release-plan.ts), and releases only when every check passes:
// - this is `main`, clean, and the same commit as GitHub's `main`;
// - CHANGELOG.md has a section for that version, which the merged PR wrote;
// - CI passed on this exact commit (CI also checks the Action's bundle is what its source builds);
// - the tag doesn't exist yet.
// Then it makes the annotated tag, pushes it (the release-tags ruleset lets only an admin create `v*` tags, so this
// runs from the owner's login), and makes the GitHub Release page from the changelog section, marked a pre-release
// below 1.0. It never moves or deletes a tag. The pins that follow (the template here, and each site's own workflow)
// are PRs of their own, reviewed as any change; it prints what to pin.
//
// Without --push it only says what it would do. `--page vX.Y.Z` instead makes a missing Release page for a tag that
// already exists, from its changelog section (with --push).

import { readFileSync } from "node:fs";
import { $, type ShellExpression } from "bun";
import { changelogSection, latestTag, nextVersion, parseTag, pinProblems, tagOf } from "./release-plan.ts";

const ROOT = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");
const push = process.argv.includes("--push");
const pageIndex = process.argv.indexOf("--page");
const pageTag = pageIndex === -1 ? undefined : process.argv[pageIndex + 1];

/** Output of a command run in the repo, trimmed; it throws, with the command's own error, when the command fails. */
const run = async (strings: TemplateStringsArray, ...values: ShellExpression[]) =>
  (
    await $(strings, ...values)
      .cwd(ROOT.pathname)
      .quiet()
      .text()
  ).trim();

/** Whether the release is a pre-release on GitHub: everything below 1.0. */
const prerelease = (tag: string) => (parseTag(tag)?.major ?? 0) < 1;

async function release(): Promise<void> {
  const problems: string[] = [];
  await run`git fetch --quiet --tags origin main`;
  const branch = await run`git branch --show-current`;
  if (branch !== "main") problems.push(`this is ${branch || "a detached HEAD"}, not main`);
  if ((await run`git status --porcelain`) !== "") problems.push("the working tree has changes");
  const head = await run`git rev-parse HEAD`;
  if (head !== (await run`git rev-parse origin/main`)) problems.push("main isn't the same commit as GitHub's main");

  const last = latestTag((await run`git tag --list ${"v*"}`).split("\n"));
  const current = last === undefined ? undefined : parseTag(last);
  if (last === undefined || current === undefined) throw new Error("no release tag to count from");
  const subjects = (await run`git log --format=%s ${last}..HEAD`).split("\n").filter((line) => line !== "");
  const next = nextVersion(current, subjects);
  if (next === undefined) {
    console.log(`Nothing to release: no fix or feature since ${last}.`);
    return;
  }
  const tag = tagOf(next);
  const notes = changelogSection(read("CHANGELOG.md"), tag);
  if (notes === undefined) problems.push(`CHANGELOG.md has no section for ${tag}`);
  if ((await run`git tag --list ${tag}`) !== "") problems.push(`${tag} already exists`);
  const ci =
    await run`gh run list --workflow ci.yml --commit ${head} --json status,conclusion --jq ${'.[0] | .status + " " + .conclusion'}`;
  if (ci !== "completed success") problems.push(`CI on ${head.slice(0, 7)} is "${ci || "not run"}", not a pass`);

  // The template should already pin the last release; a pin PR still open is worth a mention, not a stop.
  const lastSha = await run`git rev-list -n 1 ${last}`;
  const template = pinProblems(read("template/.github/workflows/tallied.yml"), { tag: last, sha: lastSha });

  console.log(`${last} → ${tag}, from ${subjects.length} commit(s) on ${head.slice(0, 7)}.`);
  for (const problem of template) console.log(`Note: the template isn't on ${last} yet: ${problem}.`);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`Not released: ${problem}.`);
    process.exitCode = 1;
    return;
  }
  if (!push) {
    console.log(`All checks pass. Run again with --push to tag ${tag} and make its Release page.`);
    return;
  }
  await run`git tag -a ${tag} ${head} -m ${`${tag}\n\n${notes}`}`;
  await run`git push --quiet origin ${`refs/tags/${tag}`}`;
  await page(tag, notes ?? "");
  console.log(`Released ${tag}. Pin it as: stunnas/tallied@${head} # ${tag}`);
  console.log("Next: a pin PR for the template here, and one for each site's workflow.");
}

/** Makes the GitHub Release page for an existing tag, from its changelog section. */
async function page(tag: string, notes: string): Promise<void> {
  const flags = prerelease(tag) ? ["--prerelease"] : [];
  await $`gh release create ${tag} --verify-tag --title ${tag} --notes ${notes} ${flags}`.cwd(ROOT.pathname).quiet();
}

async function backfill(tag: string): Promise<void> {
  if (parseTag(tag) === undefined) throw new Error(`${tag} isn't a release tag`);
  if ((await run`git tag --list ${tag}`) === "") throw new Error(`${tag} doesn't exist`);
  const notes = changelogSection(read("CHANGELOG.md"), tag);
  if (notes === undefined) throw new Error(`CHANGELOG.md has no section for ${tag}`);
  const exists = await $`gh release view ${tag}`.cwd(ROOT.pathname).quiet().nothrow();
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

await (pageTag === undefined ? release() : backfill(pageTag));
