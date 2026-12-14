// `bun run release`: releases the Tallied Action from `main`, after a fix or a feature merges. It works out the next
// version from the commits since GitHub's latest release tag (release-plan.ts), and releases only when every check in
// releaseProblems passes: this is `main`, clean, and the same commit as GitHub's `main`; CHANGELOG.md has a section for
// that version, which the merged PR wrote; CI passed on this exact commit's push to `main` (CI also checks the Action's
// bundle is what its source builds); and the tag isn't on GitHub yet.
//
// With --push it then makes the annotated tag (or uses an annotated one that a push that failed left on `head`; its
// message isn't checked, as the Release page comes from CHANGELOG.md either way), pushes it as a new tag only (no
// force, so git refuses to replace a tag already on GitHub), checks GitHub has it as an annotated tag on the released
// commit, and makes the GitHub Release page from the changelog section, marked a pre-release below 1.0. It then prints
// the release-tags ruleset, which, with the tag, is the evidence a pin PR shows to pin the release on the day it's
// made. The ruleset lets only an admin create a `v*` tag, so this runs from the owner's login; it never moves or
// deletes a tag. Pins are PRs of their own, reviewed as any change.
//
// Without --push it reads git and GitHub (fetching `main` and the latest release tag, and listing GitHub's tags) but
// tags and pushes nothing. `--page vX.Y.Z` instead makes a missing Release page for a tag that's already on GitHub,
// from its changelog section (with --push), and prints the release-tags ruleset.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { $, type ShellExpression } from "bun";
import {
  changelogSection,
  ciRunOf,
  isPrerelease,
  LOCAL_TAG_FORMAT,
  latestTag,
  localTagOf,
  nextVersion,
  objectOf,
  pageState,
  parseArgs,
  parseTag,
  pinProblems,
  releaseProblems,
  releaseTagsRuleset,
  remoteTags,
  rulesetSummary,
  TEMPLATE_WORKFLOWS,
  tagEvidence,
  tagOf,
} from "./release-plan.ts";

/** The repo whose Action this releases, as GitHub's API names it. */
const REPO = "stunnas/tallied";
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
    await run`gh run list --repo ${REPO} --workflow ci.yml --event push --branch main --commit ${head} --limit 1 --json status,conclusion,url --jq ${".[0] // empty"}`,
  );
  const localTag = localTagOf(await run`git for-each-ref --format=${LOCAL_TAG_FORMAT} ${`refs/tags/${tag}`}`);
  const problems = releaseProblems({
    branch: await run`git branch --show-current`,
    dirty: (await run`git status --porcelain`) !== "",
    head,
    originHead: await run`git rev-parse origin/main`,
    tag,
    tagExists: tags.includes(tag),
    localTag,
    notes,
    ci,
  });

  // The template should already pin the last release; a pin PR still open is worth a mention, not a stop.
  const lastSha = await run`git rev-list -n 1 ${last}`;
  const template = TEMPLATE_WORKFLOWS.flatMap((name) =>
    pinProblems(read(`template/.github/workflows/${name}`), { tag: last, sha: lastSha }).map((p) => `${name} ${p}`),
  );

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
  if (localTag === undefined) await run`git tag -a ${tag} ${head} -m ${`${tag}\n\n${notes}`}`;
  await run`git push --quiet origin ${`refs/tags/${tag}`}`;

  // From here the tag is on GitHub for good. A tag GitHub has wrong stops the release for the owner to sort out by
  // hand; one that can't be checked, or whose page fails, ends with what to check and the --page command that
  // finishes it.
  const finish = `Make its Release page with: bun run release --page ${tag} --push`;

  // What GitHub now has under the tag: an annotated tag on the released commit, or the release stops here.
  let evidence: { readonly ok: boolean; readonly line: string };
  try {
    const ref = await run`gh api ${`repos/${REPO}/git/ref/tags/${tag}`}`;
    const object = objectOf(ref);
    const tagObject = object?.type === "tag" ? await run`gh api ${`repos/${REPO}/git/tags/${object.sha}`}` : undefined;
    evidence = tagEvidence(tag, ref, tagObject, head);
  } catch (error) {
    console.error(`${tag} is pushed, but GitHub's copy of it couldn't be checked: ${(error as Error).message}`);
    console.error(`Check it is an annotated tag on ${head.slice(0, 7)}, then: ${finish}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${evidence.line}.`);
  if (!evidence.ok) {
    console.error(`Stopped before its Release page: ${tag} on GitHub isn't an annotated tag on ${head.slice(0, 7)}.`);
    console.error("Sort the tag out by hand on GitHub; don't make its Release page or pin it until it's right.");
    process.exitCode = 1;
    return;
  }
  try {
    await page(tag, notes);
  } catch (error) {
    console.error(`${tag} is pushed, but its Release page wasn't made: ${(error as Error).message}`);
    console.error(`${finish}; it prints the ruleset a same-day pin PR needs, with the tag above.`);
    process.exitCode = 1;
    return;
  }
  await printRuleset();
  console.log(`Released ${tag}. Pin it as: ${REPO}@${head} # ${tag}`);
  console.log("Next: a pin PR for the template here; each site moves its own pin.");
}

/** Prints the release-tags ruleset, the rest of a same-day pin's evidence; says so when it can't. */
async function printRuleset(): Promise<void> {
  try {
    const id = releaseTagsRuleset(await run`gh api ${`repos/${REPO}/rulesets`}`);
    if (id === undefined) {
      console.error(
        'No ruleset named "release tags" found: a pin PR has no ruleset evidence, so pin it after two weeks.',
      );
      return;
    }
    console.log(rulesetSummary(await run`gh api ${`repos/${REPO}/rulesets/${id}`}`));
  } catch (error) {
    console.error(`The ruleset couldn't be read (${(error as Error).message}); a pin PR needs it read by hand.`);
  }
}

/** Makes the GitHub Release page for a tag on GitHub, from its changelog section. */
async function page(tag: string, notes: string): Promise<void> {
  const flags = isPrerelease(tag) ? ["--prerelease"] : [];
  await run`gh release create ${tag} --repo ${REPO} --verify-tag --title ${tag} --notes ${notes} ${flags}`;
}

async function backfill(tag: string, push: boolean): Promise<void> {
  if (!(await githubTags()).includes(tag)) throw new Error(`${tag} isn't on GitHub`);
  const notes = changelogSection(read("CHANGELOG.md"), tag);
  if (notes === undefined) throw new Error(`CHANGELOG.md has no section for ${tag}`);
  const view = await $`gh release view ${tag} --repo ${REPO}`.cwd(ROOT).quiet().nothrow();
  const state = pageState(view.exitCode, view.stderr.toString());
  if (state === "exists") {
    console.log(`${tag} already has a Release page.`);
    if (push) await printRuleset();
    return;
  }
  if (state === "unknown") {
    throw new Error(`couldn't tell whether ${tag} has a Release page: ${view.stderr.toString().trim()}`);
  }
  if (!push) {
    console.log(`${tag} has no Release page. Run again with --push to make it from CHANGELOG.md.`);
    return;
  }
  await page(tag, notes);
  console.log(`Made ${tag}'s Release page.`);
  await printRuleset();
}

const args = parseArgs(process.argv.slice(2));
if (!args.ok) {
  console.error(args.problem);
  process.exitCode = 1;
} else if (args.page === undefined) await release(args.push);
else await backfill(args.page, args.push);
