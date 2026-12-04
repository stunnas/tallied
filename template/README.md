# Tallied template

The files a user copies into their own account to run Tallied: one workflow that calls the Tallied Action pinned to a
commit SHA, a config file, a Dependabot config that keeps the pins current, and this README.

**Status:** pre-release. The workflow pins the Action to a release's commit, and the comment on each `uses:` line names
the release. Your repo can be public or private; Pages and environments on a private repo need a paid plan, and the site
itself is always public. On a public repo, `tallied.yml` is public too, so give private repos only by node ID: a group's
`repos` also accepts `owner/name`, but only for a public repo, and the run refuses a private one given that way. Don't
put a name or an email in a free-text field (a group's label or an `exclude` glob). Each run reads your commits, PRs,
reviews and issues through the source tokens; which repos count is set out in the Tallied repo's README.

| File                            | Job                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| `.github/workflows/tallied.yml` | Runs daily and on demand: reads and checks (`read`), then commits (`write`) and publishes (`pages`) |
| `tallied.yml`                   | The config: sources, groups and what private work shows                                             |
| `.github/dependabot.yml`        | Weekly updates for the pinned actions, 14 days after each release                                   |

## Setting it up

1. Make a repo from these files in your personal account. Repos owned by an organization aren't supported: only the
   repo's owner can approve changes, and an organization has no person to do it.
2. Settings → Pages → Source: **GitHub Actions**, with **Enforce HTTPS** on. Then Settings → Environments →
   `github-pages` → Deployment branches and tags: **Selected branches and tags**, with only your default branch, so only
   this workflow on that branch can publish. This also protects what you approve, which is read back from the deployed
   site.
3. Keep the source tokens where only a run on the default branch can read them:
   - Before the first run, Settings → Environments → New environment `tallied-sources`, with Deployment branches and
     tags set as in step 2 (only your default branch) and no required reviewers, which would hold every daily run.
   - Each source is one account or organization, read with its own fine-grained token: resource owner that account,
     an expiry within a year, and read-only Contents, Metadata, Pull requests and Issues. Its repository selection keeps
     private repos out; every token can read all public repos, so a public repo can't be left out yet.
   - Add each source's token there as the environment secret `tallied.yml` names (`TALLIED_SOURCE_1` for the first). For
     each source after the first, also add its line under the `read` step's `env:` in the workflow, such as
     `TALLIED_SOURCE_2: ${{ secrets.TALLIED_SOURCE_2 }}`. Each is a read-only token, and the `read` job is the only one
     that sees it.
   - Add `TALLIED_EMAILS` there too: the addresses you commit with, separated by commas or new lines. Commits from your GitHub
     noreply address count without it. It's a secret so your addresses stay out of the public config.
   - A run learns each source's owner from the private repos its token can see. If a token can see none, add the
     environment secret `<secret>_OWNER` (`TALLIED_SOURCE_1_OWNER` for the first source) holding that owner's login,
     and its line under `env:` as the workflow's comment shows; a mistyped login would read the wrong owner's public
     repos, so check it.
   - Every token must act for you, the account that owns this repo, and no two sources may read the same owner; a run
     stops otherwise. A source owner other than you that you don't list in `named.owners` is never named: its public
     repos count like private ones, so don't list one of them by node ID in `tallied.yml` either (its ID would show its
     name), which a run also refuses.
   - A run started from any other branch then stops before `read` starts. This only protects the tokens if none is also
     a repository secret, which a workflow on any branch can read (if you added one before, move it here and delete the
     repository secret), and if the environment has that branch limit: one GitHub creates for a run has none, so if a
     run created it first, set the limit before adding the secrets.
   - Anyone who can push or merge to the default branch can still change the workflow to read them, so keep write access
     to yourself.
4. Recommended: add a ruleset on the default branch that requires a pull request and blocks force pushes and
   deletion, so `tallied.yml` and the workflow change only through a merged PR. Add one on the `tallied` branch, which
   will hold your data file's history, that blocks force pushes and deletion; the Action only adds commits to it. A
   personal repo can't make GitHub Actions the only one allowed to push to the `tallied` branch.
5. Recommended: Settings → Actions → General: allow only actions by GitHub and `stunnas/tallied@*`, and require actions
   to be pinned to a full-length commit SHA.
6. Run the workflow from the Actions tab. Nothing is approved yet, so this first run publishes no activity: its job
   summary lists what's waiting, by its place in `tallied.yml` (such as `/sources/0: a new source`). Check those
   entries, then start a new run (**Run workflow**, not **Re-run**) with **Approve waiting changes** ticked. From then
   on it runs daily.

## Approving changes

Any change to `tallied.yml` that would show more (a new source or a source given another secret, a newly named repo or
owner, a new anonymous row, a row's `show` raised, or `showCount` or `firstReviewTimes` turned on; the full list is in
the header of `packages/core/src/publish/widening.ts` in the Tallied repo) waits the same way: daily runs keep
publishing what you approved, and list the change in their summary until you start a new run by hand on the default
branch with the box ticked. Ticking it approves everything in `tallied.yml` on that branch at that moment, so check the
file first. Only a new run you start yourself can approve; the box does nothing on a re-run (it keeps the first
attempt's `tallied.yml`, which may be out of date), on a scheduled run, on another branch, or on a run someone else
starts. Re-running only a run's failed jobs never publishes an earlier attempt's files: if `read` passed before, nothing
is published, and if `read` runs again, it approves nothing, like a scheduled run. To approve, start a new run.

What you approved is read back from your deployed `tallied.json`, so the `read` job needs `pages: read` to find your
Pages site. If that read fails (GitHub is down, the site isn't HTTPS, or the file is damaged or from an older version of
Tallied), a run without approval stops without publishing, and your last deploy stays as it was. A new run by hand with
the box ticked publishes again, so after an update that changes the data file's version, set `schemaVersion` in
`tallied.yml` to the new version in the same change as the pin (an old one is refused), then approve one new run. An
update can also make a `show` level publish more (the Tallied README's "Private work" section lists which versions did),
so check each anonymous row's `show` before you approve that run. Right after you approve, the site can take a few
minutes to serve the new file; a run in that window may hold the changes back again, so approve again if it does.
Approval is only as safe as your default branch and your Pages site: anyone who can change either could approve changes
for you.

The `read` job runs the leak test on everything it would publish, the job summary of every run that publishes
included, and stops the run before uploading anything if a name or ID you haven't chosen to show would appear. Private
names and IDs it learns, of three characters or more, are masked in the run's log, which anyone can read when your repo
is public.
