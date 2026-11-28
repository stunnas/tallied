// Commit messages and PR titles follow Conventional Commits, because each PR is squash-merged and its title becomes
// the commit on main. defaultIgnores is off so no message skips the rules: by default commitlint passes messages such
// as Revert "...", Merge branch ..., fixup! ... and a bare version number without checking them.
export default { extends: ["@commitlint/config-conventional"], defaultIgnores: false };
