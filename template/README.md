# Set up Tallied

This folder holds everything you need to run Tallied in your own GitHub account. At the end you'll have stat cards on
your profile that update every day, published from a repo you own, with no outside service holding your tokens.

Every step can be done in your browser on github.com. Where a step says **Settings**, it means your Tallied repo's
Settings tab unless it says otherwise.

## Before you start

- **A personal GitHub account.** The repo must be owned by you, not by an organization: only the repo's owner can
  approve what gets published, and an organization has no single person to do that. You can still count an
  organization's repos ("Add an organization", below).
- **A public or private repo.** On a public repo everything here is free. On a private repo, GitHub Pages and
  environments need a paid plan. Either way, the published site is public.
- **Know that `tallied.yml` is public on a public repo.** Tallied never asks you to put a private repo's name in it:
  private repos are given by node ID only, and the run refuses a private repo given by name. Don't put a name or an
  email in a free-text field, such as a group's label or an `exclude` pattern.

**Status:** pre-release. Both workflows pin the Tallied Action to the same release's commit, and the comment on each
`uses:` line names the release.

### What's in this folder

| File                              | What it does                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `.github/workflows/tallied.yml`   | Publishes once a day, from 06:00 in your time zone or the hour you set, and whenever you start it  |
| `.github/workflows/freshness.yml` | Checks daily that your site published in the last 36 hours; if not, it fails and GitHub emails you |
| `tallied.yml`                     | Your settings: where to read from, how the cards look, and what private work shows                 |
| `.github/dependabot.yml`          | Keeps the pinned actions up to date each week, waiting 14 days after each release                  |

## Step 1: Make your repo

1. **New repository** (the **+** at the top right of GitHub). Name it anything; `stats` works well. Your cards will
   live at `https://<your-login>.github.io/<repo-name>/`.
2. Add this folder's four files at the same paths. The simplest way in the browser is **Add file → Create new file**
   once per file: type the path (typing `/` makes a folder), then paste the file's contents from the Tallied repo:
   - [`.github/workflows/tallied.yml`](https://github.com/stunnas/tallied/blob/main/template/.github/workflows/tallied.yml)
   - [`.github/workflows/freshness.yml`](https://github.com/stunnas/tallied/blob/main/template/.github/workflows/freshness.yml)
   - [`tallied.yml`](https://github.com/stunnas/tallied/blob/main/template/tallied.yml)
   - [`.github/dependabot.yml`](https://github.com/stunnas/tallied/blob/main/template/.github/dependabot.yml)

   Or, with git, clone the Tallied repo and copy the contents of its `template` folder into your repo.

Optional now, easy later: open `tallied.yml` and set your time zone, so days and hours count in yours instead of UTC.
Remove the `#` before `timezone:` and give your zone, such as `America/New_York` or `Europe/Berlin`. Your stats
publish from 06:00 in that zone each day; to pick another hour, uncomment `schedule:` and its `hour:` below it.

## Step 2: Turn on GitHub Pages

1. **Settings → Pages.** Under **Source**, pick **GitHub Actions**, and make sure **Enforce HTTPS** is on.
2. **Settings → Environments → `github-pages`** (it appears once Pages is on). Under **Deployment branches and tags**,
   pick **Selected branches and tags** and add only your default branch (usually `main`).

This means only the workflow on your default branch can publish. It also protects what you approve, which Tallied reads
back from your published site.

## Step 3: Make a safe place for your App's key

**Settings → Environments → New environment**, named exactly `tallied-sources`. Set **Deployment branches and tags** the
same way as in step 2: only your default branch. Don't add required reviewers; they would hold up every daily run.

Do this before the first run. If a run creates the environment first, it has no branch limit, so set the limit before
you add anything to it.

## Step 4: Create your GitHub App

Tallied reads your activity through a small GitHub App that only you own, the run App. It can only read: each run asks
for no more than the permissions below, and its token is revoked when the job that uses it ends (it would expire within
an hour anyway).

1. Your avatar → **Settings** (your account's, this time) → **Developer settings** → **GitHub Apps** →
   **New GitHub App**.
2. **GitHub App name:** anything, such as `<your-login>-tallied`. **Homepage URL:** your Tallied repo's URL.
3. **Webhook:** untick **Active**.
4. **Repository permissions:** set exactly these four to **Read-only**, and leave everything else at **No access**:
   - Contents
   - Issues
   - Metadata
   - Pull requests
5. No account permissions, and no events.
6. **Where can this GitHub App be installed?** Pick **Only on this account**.
7. **Create GitHub App.**

## Step 5: Give the App's details to your repo

On the App's page:

1. Copy its **Client ID**. In your Tallied repo, **Settings → Environments → `tallied-sources`** → **Add environment
   variable**: name `TALLIED_APP_CLIENT_ID`, value the Client ID.
2. Back on the App's page, **Generate a private key**. A `.pem` file downloads. In `tallied-sources`, **Add environment
   secret**: name `TALLIED_APP_KEY`, value the whole contents of that file. Then delete the file from your computer.

Keep both in the `tallied-sources` environment, never as repository secrets: a workflow on any branch can read a
repository secret. The same goes for every secret this guide adds ("Keeping it safe", below).

The key doesn't expire. Make a new one at least once a year, and whenever someone else had write access to this repo:
generate it, put it in `TALLIED_APP_KEY`, then delete the old key on the App's page so it stops working.

## Step 6: Install the App

On the App's page, **Install App**, then pick your account.

What you choose here is what Tallied reads: **All repositories**, or **Only select repositories** to keep some private
repos out entirely. Public repos can't be left out yet, since every token can read all public repos.

## Step 7: Run it and approve

1. **Actions** tab → **Tallied** → **Run workflow**, leave the box unticked, and run it.
2. Nothing is approved yet, so this first run publishes no activity. Open the run and read its job summary: it lists
   what's waiting for you, by its place in `tallied.yml`, such as `/sources/0: a new source`.
3. If that all looks right, start a new run: **Run workflow** again (not **Re-run**), this time with **Approve waiting
   changes** ticked.

That run publishes your data and cards, and a dashboard of them, which your site's address
(`https://<your-login>.github.io/<repo-name>/`) opens. From then on, Tallied runs by itself every day.

Before you move on, consider the two settings in "Lock it down", below: they make your workflow and settings change
only through a pull request you merge, and let runs use only pinned actions you allow.

## Step 8: Put the cards on your profile

Your profile README is the README in the repo named after your login (`<your-login>/<your-login>`). If you don't have
one, make a public repo with that name and tick **Add a README file**.

The approving run's job summary ends with a snippet to paste into it, also published as `cards/README.md` on your
site. Each card is an image, so you can pick the ones you like:

```html
<img src="https://<your-login>.github.io/<repo-name>/cards/profile.svg" alt="My Tallied profile card" />
```

The Tallied README's ["What you get"](https://github.com/stunnas/tallied#what-you-get) lists every card and its file
name.

## Make it yours

Layouts, color presets, light and dark, language colors and logos, trophies, groups and cards for one project are all
set in `tallied.yml`. The Tallied README's ["Make it yours"](https://github.com/stunnas/tallied#make-it-yours) shows
each one with an example, and the Tallied repo's [examples](https://github.com/stunnas/tallied/tree/main/examples) show
every card in each layout, every preset in light and dark, and every trophy. Commit a change to `tallied.yml` and the
next run draws the new look. To try looks on your own cards first, open your dashboard's Card studio
(`https://<your-login>.github.io/<repo-name>/dashboard/#studio`): pick a layout, preset, mode and language marks (and a
width to preview), then **Copy settings**, in the menu beside **Copy snippet**, gives the lines that change, to put
under `cards:` in `tallied.yml`.

Your numbers won't match GitHub's contribution count exactly, because the two count different things. The Tallied
README's ["Why your numbers differ from GitHub's"](https://github.com/stunnas/tallied#why-your-numbers-differ-from-githubs)
explains how.

### When it publishes

The workflow wakes every hour and publishes at the first wake after `schedule.hour` in `tallied.yml` (06:00 in your
time zone until you set it); for three hours after it, a wake GitHub starts late or skips is caught up, and the other
wakes stop after one short job. That costs nothing on a public repo, and about 700 Actions minutes a month on a private
one. A new hour or time zone whose time passed more than three hours before you merge it starts the next day; to
publish at once, start a run by hand. Your dashboard's Settings changes the hour, and its Help page
(`dashboard/#help`) says more, including how to have the workflow wake once a day instead.

## Optional extras

### Add your other email addresses

Commits GitHub already credits to you count without this. Add the environment secret `TALLIED_EMAILS` to
`tallied-sources` if you also commit with addresses that aren't verified on your GitHub account, or appear in others'
`Co-authored-by` lines (GitHub credits a commit's author only). Separate them with commas or new lines.

List only your own addresses: someone else's commits would count as yours. The leak test also scans for these
addresses, so without them it has none of yours to look for. They're a secret so they stay out of your public files.

### Add an organization

Each source reads one owner, and no two sources may read the same one. Your account is source 1. To count an
organization's repos too, add a second source to `tallied.yml`:

```yaml
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
  - label: s2
    kind: github
    secret: TALLIED_SOURCE_2
```

Then give it a token, in one of two ways.

**With your App (recommended).**

1. On your App's settings page, **Make public**, then have the organization's admin install it. Your same key now makes
   tokens for the organization's repos too, so when you rotate the key, tell its admin.
2. In `tallied-sources`, add the secret `TALLIED_SOURCE_2_OWNER` holding the organization's login. This keeps the login
   out of your public workflow file and masked in the log.
3. In `.github/workflows/tallied.yml`, copy source 1's token step. In the copy, change `id: source-1` to
   `id: source-2`, set `owner: ${{ secrets.TALLIED_SOURCE_2_OWNER }}`, and change its name and comment to source 2.
4. Under the `read` step's `env:`, add `TALLIED_SOURCE_2: ${{ steps.source-2.outputs.token }}`.

**With a fine-grained token.**

1. Make it from your own account (a run stops if a token acts for anyone else): resource owner the organization, an
   expiry within a year, and read-only Contents, Issues, Metadata and Pull requests. Its admin may need to approve it,
   depending on the organization's token policy.
2. Store it in `tallied-sources` as the secret `TALLIED_SOURCE_2`.
3. Under the `read` step's `env:`, add `TALLIED_SOURCE_2: ${{ secrets.TALLIED_SOURCE_2 }}`.
4. If the token can see no private repo, Tallied can't tell which owner it's for. Also add the secret
   `TALLIED_SOURCE_2_OWNER` holding the organization's login, and the line
   `TALLIED_SOURCE_2_OWNER: ${{ secrets.TALLIED_SOURCE_2_OWNER }}` under `env:`. Check the spelling: a mistyped login
   would read the wrong owner's public repos.

A new source waits for your approval, like the first run. The organization stays unnamed unless you list it in
`named.owners`: until then its public repos count like private ones. For the same reason, don't list one of its repos
by node ID (the ID would show its name); a run refuses that too.

### Lock it down

Both recommended, both under **Settings**:

- **Rules → Rulesets.** On your default branch, require a pull request and block force pushes and deletion, so
  `tallied.yml` and the workflows change only through a merged PR. On the `tallied` branch, which holds your data file's
  history, block force pushes and deletion; Tallied only ever adds commits to it. (A personal repo can't make GitHub
  Actions the only one allowed to push to the `tallied` branch.)
- **Actions → General.** Allow only actions by GitHub and `stunnas/tallied@*`, and require actions to be pinned to a
  full-length commit SHA.

## Approving changes

These changes wait for your approval:

- a new source, or a source given another secret;
- a newly named repo or owner;
- a new anonymous row, or a row's `show` level raised;
- `showCount` or `firstReviewTimes` turned on;
- the Public and private card's first publish, and contributions elsewhere's first approval;
- a group whose only active repo is private, as its row would be that repo's figures and languages ([Private work](https://github.com/stunnas/tallied/blob/main/docs/private-work.md#groups-with-one-active-private-repo)
  lists the few cases that don't wait). Activity decides it, so a group can start waiting when its public
  repos go quiet. Until you approve, the group is listed with no figures. Approving it needs the environment secret
  `TALLIED_FINGERPRINT_KEY` (below); another private repo becoming the group's only active one waits again. The run's
  job summary lists such a group, and `tallied.json` names it in `heldGroups` until you approve it, which the
  dashboard's Overview and Settings' Groups show.

The full list is in the header of `packages/core/src/publish/widening.ts` in the Tallied repo.

Everything else publishes on the next run without it, including public repos by name (turning `countReposYouDontOwn` on,
or listing them in a group's `repos`), each with its owner, and a group's label, which is free text. A group whose only
active repo is a private one waits, as above. The leak test
still stops the names it knows: a private repo the run collects and you haven't named, by its full owner/name, and by
its short name unless that is exactly (ignoring case) a word the run publishes anyway, such as a shown repo's name or a
language (never a group label); the owner of such a repo, unless a published repo shows it, you name it in
`named.owners`, or it's your own account; a source's owner not in `named.owners`, other than your own account; and the
addresses in `TALLIED_EMAILS`. Any other owner shows in the name of each of its public repos that's published. A label
can hold any other text, such as a client's name or an email you haven't listed. When a repo changes visibility on
GitHub, the next run says so without approval too: a repo with an anonymous row made public is listed by its number
beside its name, and repos the last publish showed as public that are now private are counted
([Private work](https://github.com/stunnas/tallied/blob/main/docs/private-work.md#when-a-repo-goes-public-or-private) says what that tells a reader).

Until you approve, daily runs keep publishing what you approved last, and list what's waiting in their job summary. To
approve, start a new run by hand on your default branch with **Approve waiting changes** ticked. That approves
everything in `tallied.yml` at that moment, so read the file first.

Signed in to your dashboard, the Overview lists what's waiting in `tallied.yml` the same way, and **Approve and run** starts that run
for you, once `tallied.yml` on GitHub is still the file it listed; the run still approves the file as it is when it
starts. It needs your sign-in App to have Actions write,
which also lets anyone holding a stolen sign-in token start an approving run: the Tallied README's "The sign-in
Worker" says what else. Without it, approve from the Actions tab.

Only a new run you start yourself approves. The box does nothing on a re-run (which keeps the first attempt's
`tallied.yml`, possibly out of date), a scheduled run, a run on another branch, or a run someone else starts.
Re-running only failed jobs never publishes an earlier attempt's files: if `read` passed before, nothing is published,
and if `read` runs again it approves nothing. Re-running a whole scheduled run after its time has passed publishes
nothing either: start a new run instead.

A run you start while another is going waits for it, but GitHub keeps only one run waiting, so the next hourly wake can
replace it. If your approving run shows as cancelled, start it again once the other has finished.

**How approval is remembered.** Tallied reads what you approved back from your published `tallied.json`. If it can't
(GitHub is down, the site isn't HTTPS, or the file is damaged or from an older version of Tallied), a run without
approval stops without publishing and your last cards stay as they were. A new approving run publishes again.

**Right after approving,** your site can take a few minutes to serve the new file. A run in that window may hold the
changes back again; if so, approve again.

**After an update** that changes the data file's version, set `schemaVersion` in `tallied.yml` to the new version in
the same change as the new pin (an old one is refused), then approve one new run. An update can also make a `show`
level publish more ([Private work](https://github.com/stunnas/tallied/blob/main/docs/private-work.md#what-each-version-added) lists which versions did), so check each anonymous row's
`show` first. An update can also add something to the file that no setting gates (the CHANGELOG's "Update" for that
version says what).

**Approving a group whose only active repo is private** records the group's label and a fingerprint of the label and that repo in
`tallied.json`, never its ID: a keyed hash that only your runs, with the secret `TALLIED_FINGERPRINT_KEY`, can make, so
no one else can work out which repo it is. Add the secret to the `tallied-sources` environment once, as random text of
at least 32 characters, made and stored without showing it (or paste one from a password generator when
`gh secret set TALLIED_FINGERPRINT_KEY --env tallied-sources` asks for it):

```sh
openssl rand -base64 32 | gh secret set TALLIED_FINGERPRINT_KEY --env tallied-sources
```

Without it, or with a key shorter than 32 characters or one character over and over, such a group always waits, and
the run summary says so. Changing it makes each approved group wait once more.

**Removing an anonymous row** retires its number: add it to `private.retiredNumbers` in the same change (the
dashboard's Settings, signed in, does both for you). [Private work](https://github.com/stunnas/tallied/blob/main/docs/private-work.md#row-numbers-are-never-reused)
says when a run stops over a number.

## Keeping it safe

- **The leak test.** Before anything is uploaded, the `read` job checks everything it would publish, job summary
  included, and stops the run if a name or ID you haven't chosen to show would appear. The dashboard's own files are
  the exception: they're the same for everyone, hold none of your data, and are published only as exact copies of the
  Action's build.
- **The log.** On a public repo anyone can read your runs' logs. Private names and IDs Tallied learns, three characters
  or more, are masked there.
- **Who can change things.** Approval is only as safe as your default branch and your Pages site: anyone who can change
  either could approve changes for you. Anyone who can push or merge to your default branch could also change the
  workflow to use your key, so keep write access to yourself.
- **Re-pointing a source isn't gated.** Changing a token step's `owner`, its owner secret's value (such as
  `TALLIED_SOURCE_2_OWNER`), or storing another owner's token under the same secret name, isn't a change the run asks
  you to approve. To read another account, add a new source with a new label and secret name, so it waits for you.
- **The freshness alarm.** `.github/workflows/freshness.yml` runs every day at 14:30 UTC and fails when your site
  hasn't published lately; its opening comment lists exactly when. GitHub emails a failed scheduled run to whoever last
  changed that file's schedule, which is you if you added the file. Set up before this file existed? Add it the same
  way as in step 1; it needs no secret and no setting. It catches the daily workflow stopping quietly, turned off or
  failing. It can't catch what stops both workflows, since both live in this repo: a stolen sign-in token with Actions
  write turning both off, or GitHub's 60-day pause for quiet repos if the daily workflow's keepalive doesn't prevent it. Before your
  first run it fails, as there's nothing to check yet; run **Freshness alarm** by hand after step 7 to see it pass.
- **Other branches.** With the branch limits from steps 2 and 3, a run started from any other branch stops before it
  reads anything. That protects your key and tokens only while none of them is also a repository secret, which a
  workflow on any branch can read: keep every one in `tallied-sources`, and if you ever added one as a repository
  secret, move it there and delete the repository secret.

## Set up before v0.4.0?

A setup with a fine-grained `TALLIED_SOURCE_1` keeps working.

- **If it reads your own account,** you can move it to the App: follow steps 3 to 6, add the App's token step, and
  change the `TALLIED_SOURCE_1` line under `env:` to `TALLIED_SOURCE_1: ${{ steps.source-1.outputs.token }}` (there
  can be only one). Then delete the `TALLIED_SOURCE_1` secret and any `TALLIED_SOURCE_1_OWNER` line and secret, and
  revoke the token.
- **If it reads another owner,** keep its `env:` line as it is, and add the App source for your own account as a new
  source, with its own label, secret name and step `id`.

Either way, make sure every secret you keep is in `tallied-sources`, not a repository secret ("Keeping it safe").
