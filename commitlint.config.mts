// Commit messages and PR titles follow Conventional Commits, because each PR is squash-merged and its title becomes
// the commit on main. defaultIgnores is off so no message skips the rules: by default commitlint passes messages such
// as Revert "...", Merge branch ..., fixup! ... and a bare version number without checking them.
// The one exception is the merge commit GitHub's "Update branch" button adds to a PR branch when main moves on (main's
// ruleset needs an up-to-date branch). It never reaches main, since the squash commit takes the PR title, which CI
// checks on its own. Only that exact message is skipped: the target is main and the branch name has no spaces.
const updateBranchMerge = /^Merge branch 'main' into [^\s']+$/;

export default {
  extends: ["@commitlint/config-conventional"],
  defaultIgnores: false,
  ignores: [(message: string) => updateBranchMerge.test(message.trim())],
};
