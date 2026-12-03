// Commit messages and PR titles follow Conventional Commits, because each PR is squash-merged and its title becomes the
// commit on main. defaultIgnores is off, so commitlint's default skips don't apply: by default it passes messages such
// as Revert "...", Merge branch ..., fixup! ... and a bare version number without checking them.
// One exception, only where CI sets COMMITLINT_UPDATE_MERGES=skip (the step that checks a PR's own commits): the merge
// commit GitHub's "Update branch" button adds when main moves on, since main's ruleset needs an up-to-date branch. It
// never reaches main, because the squash commit takes the PR title, and the title step sets the variable to check, so a
// title written like that merge still fails. Only that exact message is skipped: from main, into a branch name with no
// whitespace or single quotes, with no body. A merge with any other message, such as one naming another repo, isn't
// skipped. commitlint sees only the message, so any branch commit written that way skips this step too; that's
// accepted, since branch commits reach main only through the squash, and reviewers still read their diffs.
const updateBranchMerge = /^Merge branch 'main' into [^\s']+$/;
const skipUpdateMerges = process.env.COMMITLINT_UPDATE_MERGES === "skip";

export default {
  extends: ["@commitlint/config-conventional"],
  defaultIgnores: false,
  ignores: [(message: string) => skipUpdateMerges && updateBranchMerge.test(message.trim())],
};
