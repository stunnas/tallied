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
3. Give the run read-only access to your repos through your own GitHub App, the run App, kept where only a run on the
   default branch can use it:
   - Before the first run, Settings → Environments → New environment `tallied-sources`, with Deployment branches and
     tags set as in step 2 (only your default branch) and no required reviewers, which would hold every daily run.
   - Make the App: your avatar → Settings → Developer settings → GitHub Apps → **New GitHub App**. Give it any name and
     your repo's URL as the homepage, turn **Webhook** off, and give it only these repository permissions, all
     **Read-only**: Contents, Issues, Metadata and Pull requests. No account permissions, no events, and **Only on this
     account**. Each run asks for no more than these, and its token is revoked when the job ends (it expires within an
     hour anyway).
   - On the App's page, copy its **Client ID** into the environment as the variable `TALLIED_APP_CLIENT_ID`. Then
     **Generate a private key**, paste the whole downloaded `.pem` file into the environment secret `TALLIED_APP_KEY`,
     and delete the file. The key doesn't expire, so make a new one at least once a year, and whenever someone else had
     write access to this repo: put it in `TALLIED_APP_KEY`, then delete the old key on the App's page so it stops
     working.
   - **Install App** on your account. Its repository selection is what the run reads: **All repositories**, or only some
     to keep private ones out; every token can read all public repos, so a public repo can't be left out yet.
   - The workflow makes source 1's token for your own account (`owner: ${{ github.repository_owner }}`). Each source
     reads one owner, and no two sources may read the same one.
   - Optional: add `TALLIED_EMAILS` there too, your own addresses only, separated by commas or new lines: those you
     commit with that aren't verified on your GitHub account, and any of yours that appear in others' `Co-authored-by`
     lines, since GitHub's attribution covers a commit's author only. Never list someone else's address: their commits
     would count as yours. Commits GitHub attributes to you already count. The leak test also scans for these
     addresses, so without them it has none of yours to look for (the Tallied README, "The Action"). It's a secret so
     your addresses stay out of the public config.
   - An organization's repos are a second source, added to `tallied.yml` with `secret: TALLIED_SOURCE_2`, in one of two
     ways:
     - **Your run App:** make the App public (its settings, **Make public**) and have the organization's admin install
       it. The same key then makes tokens for the organization's repos too, so rotate it as above and tell its admin
       when you do. Add the organization's login as the environment secret `TALLIED_SOURCE_2_OWNER`, which keeps it
       out of the public workflow file and masked in the log. Copy source 1's token step, with `id: source-2`,
       `owner: ${{ secrets.TALLIED_SOURCE_2_OWNER }}`, and its name and comment changed to source 2. Its line under
       the `read` step's `env:` is `TALLIED_SOURCE_2: ${{ steps.source-2.outputs.token }}`.
     - **A fine-grained token** you make from your own account (a run stops if a token acts for anyone else): resource
       owner the organization, an expiry within a year, read-only Contents, Metadata, Pull requests and Issues,
       approved by its admin where its token policy requires that. Store it as the environment secret
       `TALLIED_SOURCE_2`. Its line under `env:` is `TALLIED_SOURCE_2: ${{ secrets.TALLIED_SOURCE_2 }}`.

     If the fine-grained token can see no private repo, also add the environment secret `TALLIED_SOURCE_2_OWNER`
     holding the organization's login, and the line `TALLIED_SOURCE_2_OWNER: ${{ secrets.TALLIED_SOURCE_2_OWNER }}`;
     a mistyped login would read the wrong owner's public repos, so check it.
   - Pointing a source at another account, by changing its step's `owner` or its owner secret's value (such as
     `TALLIED_SOURCE_2_OWNER`), or by storing another owner's token under the same secret name, isn't a change the run
     asks you to approve. Add a new source instead (a new label and a new
     secret name in `tallied.yml`), so the first run waits for your approval.
   - Set up before v0.4.0 with a fine-grained `TALLIED_SOURCE_1`? It keeps working. If it reads your own account, you
     can move it to the run App: add the App's step, change the `TALLIED_SOURCE_1` line under `env:` to
     `TALLIED_SOURCE_1: ${{ steps.source-1.outputs.token }}` (there can be only one), then delete the
     `TALLIED_SOURCE_1` secret and any `TALLIED_SOURCE_1_OWNER` line and secret, and revoke the token. If it reads
     another owner, keep its `env:` line as it is, and add the App source for your own account as a new source, with
     its own label, secret name and step `id`.
   - A source owner other than you that you don't list in `named.owners` is never named: its public repos count like
     private ones, so don't list one of them by node ID in `tallied.yml` either (its ID would show its name), which a run
     also refuses.
   - With that branch limit, a run started from any other branch stops before `read` starts. This only protects the key
     and tokens if none is also a repository secret, which a workflow on any branch can read (if you added one before,
     move it here and delete the repository secret), and if the environment has that branch limit: one GitHub creates
     for a run has none, so if a run created it first, set the limit before adding the secrets.
   - Anyone who can push or merge to the default branch can still change the workflow to use them, so keep write access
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
owner, a new anonymous row, a row's `show` raised, or `showCount` or `firstReviewTimes` turned on), and two things with
no setting (the Split card's first publish, and contributions elsewhere's first approval) wait the same way. The full
list is in the header of `packages/core/src/publish/widening.ts` in the Tallied repo. Meanwhile daily runs keep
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
