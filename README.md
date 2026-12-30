# Tallied

Your work, tallied. Tallied turns your GitHub activity into stat cards for your profile README and a data file you can
build on. It runs as a GitHub Action in your own account, so no outside server ever holds your tokens, and your private
work counts in every total without its names appearing anywhere unless you choose to show them.

<img src="https://stunnas.github.io/stats/cards/profile.svg" alt="An example Tallied profile card: commits in the past year, PRs merged, the current streak, top languages and trophies" dir="auto">

**Status:** pre-release. It works end to end and runs on a real profile every day, but settings may still change
between versions; [CHANGELOG.md](CHANGELOG.md) says what each release changes and what to update.

## What you get

Once a day, Tallied reads your commits, pull requests, reviews, issues and releases, and publishes to your own GitHub
Pages site:

- **Eight cards**, each in a wide and a narrow size:

  | Card               | File            | Shows                                                                                    |
  | ------------------ | --------------- | ---------------------------------------------------------------------------------------- |
  | Profile            | `profile`       | Commits in the past year, PRs merged, reviews, your streak, top languages and trophies   |
  | Languages          | `languages`     | Your top languages by lines you changed                                                  |
  | Activity           | `activity`      | Your year as tally marks, with active days and streaks                                   |
  | Rhythm             | `rhythm`        | When you work: busiest hour and weekday, and your coding sessions                        |
  | Pull requests      | `pull-requests` | PRs merged and closed, reviews given, and how fast they move                             |
  | Commit style       | `commit-style`  | Typical commit size, commit types and message habits                                     |
  | Projects           | `projects`      | Active and quiet projects, stars, followers, releases and how much of your work is tests |
  | Public and private | `split`         | How your work splits between public and private repos, with no private names             |

  Each is at `cards/<file>.svg` on your site, and `cards/<file>-narrow.svg` for the narrow size.

- **Your own data file**, `tallied.json`: daily counts you can build your own pages and charts on.
- **A ready-made snippet** to paste into your profile README.
- **A dashboard** at `dashboard/` on your site, which the site's own address opens: a read-only overview of your year,
  with each stat card and a few of its figures beside it, and a Trophies tab with every trophy's tile, earned or not,
  filtered by whether you've earned it and by card, a Card studio that draws your cards in any layout, preset, mode
  and width, and Settings, which shows your published settings, read-only unless you sign in to edit them
  (from v0.6.0; see [The sign-in Worker](#the-sign-in-worker)). It's the same page for everyone and holds none of your data: it reads `tallied.json`, the cards, their
  snippet, the trophy tiles and the card settings (`cards/look.json`) when someone opens it.
- **A tile for every trophy** at `cards/trophies/<id>.svg`, drawn at the level you've earned.

## Get started

Setting up happens all in your browser, and is free on a public repo. The full walkthrough is in
[`template/README.md`](template/README.md); in short:

1. Make a repo from the [`template`](template/) folder in your personal account.
2. Turn on GitHub Pages for it.
3. Make a protected place for your App's key (an environment only your default branch can use), then create your own
   small GitHub App, which gives each run read-only access to your repos.
4. Run the workflow once, check what it would publish, and approve it.
5. Paste the card snippet into your profile README. From then on it updates every day.

## Make it yours

Everything is set in one file, `tallied.yml`, in your repo. Change it, and the next run draws the new look. To see
every card in each layout, every preset in light and dark, the language options and every trophy, browse the
[examples](examples/).

Each example below shows only the keys it's about. Add them to your `tallied.yml` alongside what's already there: a key
such as `cards:` may appear only once, so put every `cards` setting under one `cards:`.

### The look

```yaml
cards:
  layout: ledger # signal (the default), instrument or ledger
  preset: deep-sea # any preset below
  mode: auto # auto follows the reader's light or dark mode; or light, or dark
```

- **Layouts:** `signal` puts one big number up front, `instrument` lays the figures out as a grid, and `ledger` lists
  them in ruled rows.
- **Presets:** `signal`, `instrument`, `ledger`, `monochrome`, `high-contrast`, `matrix`, `synthwave`, `sunrise`,
  `deep-sea`, `forest`, `bubblegum` and `ember`. Every preset has a light and a dark version, and every one is checked
  for readable contrast.
- Any layout works with any preset, so you can mix them freely.

### Languages

```yaml
cards:
  languageColors: language # each language in its own color, or preset for the preset's palette
  languageMarks: logo # each language's logo, or square for a colored square
  languageColorOverrides: # pick your own color for any language
    TypeScript: "#3178c6"
languages:
  minShare: 0.02 # languages under 2% of your lines go to Other
  hide: [Markdown] # languages the cards and the dashboard don't name
exclude: ["docs/**", "*.snap"] # paths whose lines don't count
```

Cards show up to four of your top languages and fold the rest into Other. Languages count the way GitHub groups them, so
TSX counts as TypeScript. A language in `hide` isn't named on the cards or the dashboard: the next language takes its
place, and its lines still count in every total and in Other. `tallied.json` still lists it, so hiding isn't for
secrets; it waits for no approval, since hiding only shows less.

### Trophies

The profile card shows up to three trophies you've earned, such as `night-owl`, `early-bird`, `polyglot`,
`merge-train`, `full-tally`, `shipper` or `test-minded`. [Every trophy](examples/trophies/README.md), with how it's
earned and its levels, is in the examples, and the dashboard's Trophies tab shows yours, every one at the level you've
earned. On the Trophies tab, a trophy that reads a setting you haven't turned on (such as `timezone`) says "Needs a
setting" rather than "Not yet". A tile marks the level you've reached in its levels line: that level in the full text
color, where the rest of the line is muted, underlined in the tally's color. By default the card picks your highest; to
choose which of your earned ones show, in order (a picked trophy shows once you've earned it):

```yaml
cards:
  trophies: [night-owl, polyglot, merge-train]
```

### Your time zone

```yaml
timezone: America/New_York
```

Days, hours, streaks and the Rhythm card follow it. Until you set one, everything counts in UTC. (Contributions
elsewhere, work GitHub counts that no source reads, always count by UTC day, since that's how GitHub gives them.)

### When it publishes

```yaml
schedule:
  hour: 22
```

Your stats publish once a day, from this hour in your time zone (06:00 until you set one), with a workflow that wakes
every hour, as the template's does from its v0.9.0 pin: it publishes at the first wake after the hour,
and for three hours after it a wake GitHub starts late or skips is caught up by the next; the other wakes stop after
one short job. A run that keeps failing is tried on those wakes, then again the next day. The wakes cost nothing on a
public repo; on a private one GitHub counts each job as at least a minute, about 700 minutes a month. To spend less,
make the workflow wake once a day: set its `cron` line (in UTC), remove its `due` job, remove `needs: due` and `read`'s
`if:` line, and cut `keepalive`'s `if:` back to `github.event_name == 'schedule'`; it then runs at that time, without
the hour. A new hour or time zone whose time passed more than three hours before you
merge it starts the next day, which can leave more than 36 hours since the last publish, so the freshness alarm may
email you; a run started by hand publishes at once. Settings changes the hour; it can't change the workflow file, by design. A workflow from before
v0.9.0 runs once a day at its own time whatever the hour says, until you move it to the template's (the CHANGELOG's
v0.9.0 "Update").

### More than one account

Add an organization's repos as a second source, by your App or by a token ([the setup
guide](template/README.md#add-an-organization) shows both). Groups then let you split your work, such as personal
against studio:

```yaml
groups:
  - { label: Personal, sources: [s1] }
  - { label: Studio, sources: [s2] }
```

Listing `groups` replaces the default single group, `All`, so list a group for every source.

### Cards for one project or group

Add up to 20 extra cards that count only one group or one repo:

```yaml
cards:
  scoped:
    - { card: languages, group: Studio } # a group from `groups`, or All when you list none
    - { card: rhythm, repo: you/your-project } # a public repo, as owner/name
```

Each is published as `cards/<card>-<n>.svg` and `cards/<card>-<n>-narrow.svg`, numbered from 1 by its place in the
list. A private repo gets a card only when it's in `named.repos`, given by its node ID; an unnamed or anonymous one
never does.

### What your private work shows

Private work always counts in your totals. Its names stay hidden unless you choose otherwise:

```yaml
private:
  anonymousRows: [{ id: R_kgDOAAAAAA, number: 1 }] # one private repo as "Private project 1"
  showCount: true # say how many private repos were counted
named:
  repos: [R_kgDOBBBBBB] # private repos you want shown by name
  owners: [your-org] # organizations whose public repos may appear by name
```

A private repo is always given by its node ID, never its name, so `tallied.yml` can't reveal it. The IDs above are
placeholders: to find a repo's node ID, run `gh api repos/OWNER/NAME --jq .node_id`. Settings' Privacy section, signed
in, adds and removes anonymous rows, and its Names and reviews section adds and removes named repos and owners; both
give a command that lists your private repos with their IDs ([The dashboard](#the-dashboard)).

Some changes, such as naming a private repo or adding a source, wait until you approve them with one run you start by
hand; until then, daily runs keep publishing what you approved last. The rest, public repos by name and group labels
included, publish on the next run ([Approving changes](template/README.md#approving-changes)).

The full list of settings, with what each does, is in the schema,
[`packages/core/schemas/tallied-config.schema.json`](packages/core/schemas/tallied-config.schema.json).

## Why your numbers differ from GitHub's

Tallied and GitHub count different things, so their numbers rarely match. Both are right.

GitHub's profile shows one number, "contributions in the last year", that adds every kind of contribution together:
commits to a repo's default branch (or `gh-pages`), PRs opened, reviews, issues opened and repos created
([GitHub's rules for which commits count](https://docs.github.com/en/account-and-profile/how-tos/contribution-settings/troubleshooting-missing-contributions)).
Tallied shows each kind on its own:

|             | GitHub's contribution count                                                            | Tallied                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What counts | Every kind of contribution, added into one number                                      | Commits, PRs merged, reviews and so on, each its own figure                                                                                             |
| Merged PRs  | Counted twice: once as the PR, and again as the commits it lands on the default branch | The commits count as commits and the PR as a PR, in separate figures                                                                                    |
| Merges      | A merge commit counts as a commit                                                      | The cards' commit counts leave merge commits out; the Rhythm card, the Public and private card's hours, and `tallied.json`'s daily commits include them |
| Days        | UTC                                                                                    | Your time zone, once you set one                                                                                                                        |

**Languages.** GitHub's profile has no language figure. GitHub's language bar on a repo, and many stats tools, measure
the size of every file in your repos, whoever wrote it and whenever. Tallied counts the lines you changed yourself in
the past year, leaving out generated, vendored and lock files. Bulk imports, such as a commit that adds a whole
library, are counted apart, so one big paste doesn't swamp your languages.

## Your privacy

- Tallied runs only in your account. It reads your repos with read-only tokens, and writes only to its own repo: its
  `tallied` branch and Pages site, on scheduled runs re-enabling its own workflow so the daily schedule is less
  likely to pause, and, when you save from the dashboard's Settings, a `tallied-settings-…` branch and a pull request
  for you to merge. The tokens your App makes last one run; a fine-grained token, if you use one for an organization,
  lasts until it expires.
- The names and IDs of private repos you haven't listed, and your sources' owners you haven't named (other than the
  account that owns your Tallied repo), never appear in anything published, except a private repo's short name when it's
  exactly (ignoring case) a word the run publishes anyway, such as a shown repo's name or a language (never a group
  label); any other owner appears in its public repos' names ([Approving changes](template/README.md#approving-changes)
  has the exact rule). Before each publish, a leak test checks every file and stops the run if one would. The one
  exception is the dashboard's own files, which are the same for everyone and hold no data: each is published only as an
  exact copy of the Action's build, checked by its SHA-256, and isn't scanned ([The dashboard](#the-dashboard) says
  why). Tallied never writes a commit's email address anywhere; the leak test also checks for the addresses you list in
  `TALLIED_EMAILS`.
- If you sign in to the dashboard's Settings, GitHub's token for the sign-in App is kept in that browser tab for at
  most 8 hours. It can write your Tallied repo's contents and pull requests, which Save needs, and, if you give the
  sign-in App Actions write, start its runs, which Approve and run needs
  ([The sign-in Worker](#the-sign-in-worker) says what can reach it, and all a stolen token could do).
- On a public repo the run's log is public too. Private names and IDs of three characters or more are masked there.
- Private work still counts in full, in every total.

The exact rules are in ["Private work"](#private-work-whats-published-and-the-leak-test) below.

---

The rest of this README is for contributors: how Tallied is built, and the rules behind what it publishes.

## Folder map

| Folder            | Job                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.claude/`        | Claude Code project settings (AI attribution turned off)                                                                                                                                                                                                 |
| `.github/`        | CI and live-check workflows, Dependabot config and the security policy (`SECURITY.md`)                                                                                                                                                                   |
| `packages/`       | One package per job: core, source-github, render-cards, dashboard, widgets, action, worker (the sign-in Worker) and create-tallied (the setup command, not published yet), and fixtures (test-only). Each `package.json` `description` says what it does |
| `template/`       | The files a user copies to set Tallied up                                                                                                                                                                                                                |
| `action.yml`      | The Action's definition; its code is `packages/action`, bundled into `packages/action/dist/`                                                                                                                                                             |
| `CHANGELOG.md`    | What each release changes ([Releasing](#releasing))                                                                                                                                                                                                      |
| `examples/`       | The card and trophy gallery, drawn from made-up figures by `bun run examples` (from `packages/render-cards/src/examples/`)                                                                                                                               |
| `tokens/`         | The design tokens (`tallied.tokens.json`, W3C Design Tokens Format) and the tests that check their shape and contrast                                                                                                                                    |
| `tests/fixtures/` | Static test inputs that aren't tied to one package, such as the broken workflow CI's lint check must reject (git fixture repos: `packages/fixtures`)                                                                                                     |

## Run it locally

Needs [Bun](https://bun.sh), at the version set by `BUN_VERSION` in `.github/workflows/ci.yml`; [git](https://git-scm.com),
which the tests run to build fixture repos (tested on Linux in CI and on macOS by hand, not yet on Windows); for
the secret scan, [gitleaks](https://github.com/gitleaks/gitleaks) at the version CI pins there; and, for the
dashboard's browser tests (`bun run e2e`), [Google Chrome](https://www.google.com/chrome/).

| Command                                                                         | What it does                                                                                                                               |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `bun install --frozen-lockfile --ignore-scripts`                                | Installs the dependencies from the lockfile, with install scripts off                                                                      |
| `bun run lint`                                                                  | Checks formatting and lint rules (Biome)                                                                                                   |
| `bun run format`                                                                | Fixes formatting and safe lint issues                                                                                                      |
| `bun run typecheck`                                                             | Type-checks everything in strict mode                                                                                                      |
| `bun run test`                                                                  | Runs the tests                                                                                                                             |
| `bun run schemas`                                                               | Rewrites the published JSON Schema files from their TypeBox source                                                                         |
| `bun run fonts`                                                                 | Rewrites the card fonts' manifest from the font files                                                                                      |
| `bun run examples`                                                              | Redraws the gallery in `examples/`; a test fails when it's out of date                                                                     |
| `bun run release`                                                               | Checks a release is ready; `--push` tags it and makes its GitHub page ([Releasing](#releasing))                                            |
| `bun run build`                                                                 | Rebuilds the Action bundle, the dashboard and their notices in `packages/action/dist/`                                                     |
| `node packages/action/scripts/smoke.ts`                                         | Runs the bundle under Node 24, as GitHub does                                                                                              |
| `bun run e2e`                                                                   | Runs the dashboard's browser tests in your installed Chrome, after `bun run build`                                                         |
| `bun packages/core/scripts/leak-test-size.ts`                                   | Times the leak test at a real account's size and checks the data file's size                                                               |
| `gitleaks git --redact --log-opts="--text --all"`                               | Scans the history for secrets, the Action bundle's changes included                                                                        |
| `GITHUB_TOKEN=… bun packages/action/scripts/live-check.ts`                      | Runs the live check (below) with an App installation token on public repos only                                                            |
| `TALLIED_FRESHNESS_URL=… bun packages/action/scripts/freshness.ts`              | Checks a site's `tallied.json` was published in the last 36 hours (the freshness alarm, below)                                             |
| `bun packages/create-tallied/scripts/build.ts`                                  | Builds the setup command (below) into `packages/create-tallied/dist/index.js`                                                              |
| `node packages/create-tallied/dist/index.js [name] [--timezone <zone>] [--yes]` | Runs the setup command against your gh login: it creates or changes a repo in your account, makes GitHub Apps and can deploy to Cloudflare |

**The setup command.** `packages/create-tallied` will be `npm create tallied`; it isn't published yet. It runs on
Node 22 or later and works through GitHub's CLI, `gh` (a current release, signed in with the `repo` or `public_repo`
scope and `workflow`). It asks a repo name (`stats` by default) and the time zone (or takes `--timezone <zone>` and
`--yes`), then creates a public repo with `tallied.yml` first, the template's other three files and a README, turns
on Pages published by the workflow, and lets the default branch deploy to the `github-pages` and `tallied-sources`
environments, which it limits to that branch when it makes them; in existing ones it keeps their reviewers and wait
timer, and names any other branch or tag they also allow. Each step checks what's there first, so running it again
finishes a setup that stopped and changes nothing that's done; it never overwrites a file, and it refuses an existing
repo that isn't a Tallied repo, or a name GitHub follows to one renamed or moved. The template is built into the
bundle from `template/`. It then makes the run App through GitHub's App manifest flow, which needs your browser and a
terminal for the install wait's keys (with no terminal, it leaves this step): a page on 127.0.0.1 only, answering only
requests addressed to it, sends GitHub the App's settings (the four read-only permissions, no webhook, installable only
on your account); you confirm in your browser, and GitHub sends a one-time code back to that page, taken only with the
random state it was given. The page keeps that tab waiting until the App is made, then sends it on to the App's install
page, so the whole step stays in one tab (if that takes over a minute, or no App came of it, the tab says to go back to
the terminal), and then stops. The App GitHub hands back must be yours, with exactly those
permissions, or nothing is stored. The command stores its private key as `TALLIED_APP_KEY` (through `gh secret set`, on
stdin, never printed or written to a file) and its client ID as `TALLIED_APP_CLIENT_ID` in `tallied-sources`, drops
the App's other secrets, and waits while you install it in that tab, checking every few seconds, with a request the key
signs, until it's installed (for about 15 minutes; Enter checks at once, s moves on). While it waits, a spinner shows;
where `NO_COLOR`, `TERM=dumb` or `CI` is set, it holds still, and under `TERM=dumb` (Emacs' shell, for one) the output
has no colour or redrawn lines, only plain ones. Then, installed or not, it saves the App's logo, the Tallied mark as a
512 by 512 PNG the command draws itself, to a new folder in the system's temporary folder, shows it in your file
manager and links to the App's settings page, where Display information → Upload a logo takes it: GitHub sets an App's
logo only there, never from its manifest or the API. One it can't draw or save is a note saying why. A run that finds
both names stored skips the whole run App step. Its last lines say
what it doesn't do yet, with a link to where the guide carries on.

Then it offers to set up sign-in ([The sign-in Worker](#the-sign-in-worker)), which needs a free Cloudflare account and
Node 22.12 or later:

| Step                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| wrangler              | Cloudflare's CLI, at one exact version: `packages/create-tallied/wrangler` pins it and its whole tree in a lockfile (each package with its integrity hash, Dependabot keeping it current), which the bundle carries. It's installed with `npm ci --ignore-scripts` (no install scripts run) into a new private folder, removed at the end (npm keeps its download cache, as for any npm install); on Windows only when started by `npm create`. npm and wrangler get only the environment variables they need, never a GitHub token |
| Cloudflare login      | `wrangler login` in your browser if it isn't signed in, asking only `account:read`, `user:read`, `workers:write` and `workers_scripts:write`, plus `offline_access`, which wrangler adds so the login lasts; wrangler keeps that login until `wrangler logout`                                                                                                                                                                                                                                                                      |
| The Worker            | Deployed as `tallied-sign-in-<repo>` (the repo's name in lowercase letters, digits and hyphens) on your account's `workers.dev` address, from another new private folder holding only the Worker the bundle carries and its config. An account with no `workers.dev` subdomain yet gets one first: the command hands over to wrangler in the terminal, which asks for it (it becomes part of the Worker's public address)                                                                                                           |
| The sign-in App       | Made the same way as the run App, with the Worker's callback, Contents and Pull requests write (for Save), Actions write (for Approve and run) and Metadata read. To approve only from the Actions tab, remove Actions write on the App's permissions page afterwards                                                                                                                                                                                                                                                               |
| The Worker's settings | The App's client ID, its client secret and a random key of the Worker's own, the secrets to wrangler on stdin, never printed or written to a file; then it checks the Worker sends sign-ins on to GitHub                                                                                                                                                                                                                                                                                                                            |
| `TALLIED_SIGN_IN_URL` | Set to the Worker's address, which each run then publishes with the dashboard, so the address, your `workers.dev` subdomain included, is public                                                                                                                                                                                                                                                                                                                                                                                     |
| The install           | Sends the browser on to the App's install page, as for the run App, and checks every few seconds that it's on this repo alone, listing its repos with a token that can only read metadata, which it then revokes. The App's private key is used only for this check and never stored                                                                                                                                                                                                                                                |
| The logo              | The sign-in App's own logo, the mark with a key badge, saved, shown and linked as the run App's                                                                                                                                                                                                                                                                                                                                                                                                                                     |

A run that finds `TALLIED_SIGN_IN_URL` set skips sign-in. One that stops after making the App says what to do with it:
usually to delete it before running the command again, since a new run makes a new App.

Last, once the run App's key is stored, it does the first run and its approval in one run, not the guide's two. It
works out what's waiting for approval with the core it was built with, as the run and the dashboard do
(`tallied.yml` against the approved settings in the site's published `tallied.json`, read with the run's own
data-file reader, none on a first run), lists it by its place in `tallied.yml`, and on a yes starts the workflow with
**Approve waiting changes** ticked, through your `gh` login, so the run approves as the repo's owner. The run approves
everything waiting by the rule of the Action version your workflow pins, which may count differently from the
command's list, so the question asks to approve everything waiting. The run is also the end-to-end check: if the run App or a source
doesn't work, it fails before publishing anything, and the command says so with the run's link. It follows the run
until it ends (for up to 45 minutes), then reads `tallied.json` again, past Pages' cache, to confirm what it listed is
now approved. It starts nothing if `tallied.yml` changed after the list was shown, and a site already published with
nothing waiting is left as it is.

**The live check.** Tests replay saved GitHub answers, so they can't see GitHub change.
`.github/workflows/live-check.yml` runs every Monday on `main`, and by hand on the branch it's started on, never on a PR
or a push. It runs the Action's read path against GitHub's real API for one public account (`stunnas`), with the
template's `tallied.yml`, and checks the data file with the leak test and its schema. The workflow's own token is an App
installation token, as a run's is, so the check reads exactly as a run does: the user is that account, looked up by
login, and the source's owner is the account the installation belongs to. The check reads public data only: before
collecting it reads the repos the token's installation can read and stops unless GitHub marks every one public, and it
fails on any private repo collected. To
prove it really read, the account's commits, PRs and releases in `stunnas/tallied` over 2026-12-01 to 2026-12-03 must
match fixed figures exactly (`packages/action/src/live-check.ts`). A red run blocks nothing; it means GitHub, or
Tallied's reading of it, changed.

**The freshness alarm.** `.github/workflows/freshness.yml` runs daily at 14:30 UTC, and by hand, and fails, through
`packages/action/scripts/freshness.ts` (with the age rule of the Action's `freshness` command, below), when the site named by the repository variable `TALLIED_FRESHNESS_URL` was
published more than 36 hours ago (`MAX_HOURS` in `packages/action/src/age.ts`), or its `tallied.json` can't be read or has no usable `generatedAt`. A
failed scheduled run makes GitHub email whoever last changed the workflow's schedule. With a site that publishes at
06:00 UTC, a run that stops is caught about two days after its last publish. It watches from this repo because a site's
own workflow, once someone turns it off (a stolen sign-in token with Actions write can:
[The sign-in Worker](#the-sign-in-worker)), never runs, so it can't report itself, and the site's sign-in App is
installed only on the site's repo, not this one. The check sends no token, and stops reading past 16 MB. Like any scheduled workflow, it
pauses after 60 days without activity in this repo; regular commits keep it on.

## Config and data file schemas

`packages/core/src/schema/` defines the two files every Tallied setup will have: `tallied.yml`, the config a user
writes, and `tallied.json`, the data file every output will read. Each is written once with TypeBox, which gives both
the TypeScript types and the JSON Schema. `readConfig` and `readDataFile` check a file in stages: size, parsing,
version, schema, then the rules a schema can't express (such as references between fields, repeated entries, real dates
and time zones, language names from GitHub Linguist's list in daily and per-repo rows, commit hours and types that add
up to each row's commits, subject lengths no more than its commits and no more commits without one than commits typed
none, session lengths that add up to its sessions and
agree with their minutes, merge times and review outcomes that add up to its merged PRs and reviews, and test lines
within each row's lines). They return the problems from the first stage that finds any, each as a path into the file and
a message that never contains a value read from the file. A run also publishes `cards/look.json` (see "Cards" below),
with its own schema and reader in `look-file.ts`, sharing the config's card settings and checks. The published copies in
`packages/core/schemas/` are generated by `bun run schemas`; a test fails if they drift from the source.

Each of these files carries a `schemaVersion`; which versions a reader accepts is set out in
`packages/core/src/schema/version.ts`.

## Private work: what's published and the leak test

Private work counts in full in every total: commits, PRs, reviews, issues, lines (with imported lines, from commits over
5,000 lines, counted apart) and languages, overall and per group. Each daily row also holds that day's commits by hour
and by Conventional Commit type (`feat`, `fix` and so on, or none), commits by size in lines and by subject length in
characters, and coding sessions (runs of commits with no gap over two hours) with how many fall in each length bin,
worked out across all the repos the row covers; a commit's message is read only for its type and its subject's length,
and every merge's type is none (merges have no subject length). The rules are in the header of
`packages/core/src/commits/commit-style.ts`. Rows also hold your PRs' flow and your reviews as counts by bin: PRs closed
without merging, hours to merge, PRs by size, and your reviews by outcome, their comments and how many hours after a
PR's author marked it ready you first reviewed it (so on a quiet day, roughly when they did). No record of a single PR
or review is kept, but on a day with one PR or review a row's bins describe that one. How long your PRs wait for someone
else's first review is published only with `firstReviewTimes` (see below). The rules are in the header of
`packages/core/src/prs/pr-flow.ts`. Rows also count the releases you published in repos your sources own, and, of their
lines, those in test files (the rule is in `packages/core/src/languages/test-paths.ts`). A public or named repo's own
entry carries its stars, forks and creation day, a public one's its node ID too, and the file your follower count, as
they were when the file was made;
an unnamed private repo's never appear, even in a total. The file also says whether `tallied.yml` sets `timezone` or
leaves the UTC default (`timezoneSet`), so a reader can tell a chosen time zone, UTC included, from the default. What
Tallied never publishes is a name or identifier you haven't chosen to show, other than a private repo's short name
that's exactly (ignoring case) a word the run publishes anyway, such as a shown repo's name (never a group label). A
group whose only active repo is private would show that repo's figures and languages, so it waits for your approval,
listed with no figures, unless that repo is your only active repo of all (your totals are then its row already) or,
while `firstReviewTimes` is off, a named repo or an anonymous row already shown at `everything` (a group row has
first-review times, which a private repo's own row never shows). Activity decides it, so a group starts waiting when its
public repos go quiet. Holding a group stops only its own row: figures other published rows give by subtraction, such as
a group of two repos less one's own row, can still be worked out, and a group with an active public repo isn't held, so
on a day its public repos are quiet its row is its private repo's day. Approving one records the group's label and a
fingerprint in the file's settings: a keyed hash of the label and the repo's ID that only your runs can make, with the
secret `TALLIED_FINGERPRINT_KEY`, so no one can work out which repo it is (a changed fingerprint shows only that the
group's repo changed); without the secret such a group always waits. While it waits, the file's `heldGroups` (from schema version 0.13.0) names it,
for a dashboard to say so (the Overview names it, and Approve and run lists it as waiting); that tells a reader the group has private activity and
nothing else active, which its missing rows already hint at, and it can change from run to run ([Approving changes](template/README.md#approving-changes)). A source counts every repo its owner owns except forks. Leaving a private repo out of the repo selection of that
owner's App install or fine-grained token keeps it out of the repos, rows and totals (its contributions count in
contributions elsewhere, below, as unnamed daily totals, only while no repo the sources read is private); a public repo
can't be left out yet, since every token can read all public repos. Repos no source owns count only with
`countReposYouDontOwn` (on by default) or when a group lists them in its `repos`. The rules are in the header of
`packages/source-github/src/collect.ts`.

- Public repos, and private repos you list in `named.repos`, appear by name, except the public repos of a source owner
  that isn't in `named.owners` (and doesn't own your Tallied repo): they count like private ones, since their names
  would show the owner. From schema version 0.8.0 a named private repo's entry also carries its stars, forks and
  creation day.
- A private repo in `private.anonymousRows` appears as "Private project N", with the number stored in its entry so the
  label stays on its repo. Its `show` level limits only that row's own figures: `counts` publishes its daily commits,
  PRs, reviews and issues, its commits by hour, type and subject length, its sessions and their lengths, and its PRs closed, merge times, review outcomes,
  review comments and review response times, and its releases; `lines` adds its lines, imported lines, lines in test
  files, and commits and PRs by size; `everything`, the default, adds its languages by name too, which can identify a
  project. Before schema version 0.5.0 (the `schemaVersion` in `tallied.yml`), `everything` published the same as
  `lines`, before 0.6.0 no level published hours, types, sizes or sessions, before 0.7.0 none published PRs closed, PR
  or review times, outcomes, comments or sizes, before 0.8.0 none published releases or test lines, and before 0.9.0
  none published subject or session lengths, so check each
  row's `show` before approving the first run after updating. Opting a repo in publishes its whole history.
- A row's number is never used again once a publish has shown it, so a later repo's figures can't be read as the
  removed one's in the `tallied` branch's older files. When you remove the row, add its number to
  `private.retiredNumbers` in the same change (from schema version 0.11.0); no row may take a retired number. When the
  run can read the last publish, it holds `tallied.yml` to it and stops, approved or not, when a number that publish
  showed is now another repo's, is gone from both the rows and the list, or a retired number is taken off the list. An
  approving run that can't read the last publish (the first after an update that changes the version, or while the
  site can't be reached) has nothing to check against, so check `private.retiredNumbers` before approving one.
- Every other private repo has no row of its own.
- When a repo's visibility changes on GitHub, the next run says so in the file's `visibility` (from schema version
  0.10.0; the first run after updating to it lists nothing, as it can't read the older file). A repo that was "Private
  project N" in the last publish and is now public and shown by name is listed with its number and its name: that
  spells out, in the current file, a link the `tallied` branch's older files already allow, and it stays in that
  history. A repo the last publish showed as public that GitHub now says is private is only counted, never named in
  `visibility`, which still tells anyone reading that it went private rather than being deleted (if you name it in
  `named.repos`, it's shown by name anyway). Each public repo's entry carries its node ID, which isn't secret, so the
  next run matches by ID: a deployed file can't make the count answer for a guessed name. That ID stays in the
  `tallied` branch's history, so if the repo later goes private and you give it an anonymous row, which lists the
  same ID in `tallied.yml`, anyone can see which "Private project N" it became; its daily figures, which the row
  publishes back through its whole history, would show that anyway. A repo made public that had no anonymous row
  isn't listed. The rules are in the header of `packages/core/src/publish/visibility.ts`.
- Language names come from GitHub Linguist's list; anything else is published as Other, so a project- or client-named
  file extension is never published as a language. A language Linguist puts in a group counts as that group, as GitHub's
  own language statistics count it: TSX as TypeScript, JSON with Comments as JSON.
- How many private repos were counted is published only with `private.showCount`.
- How long your PRs wait for someone else's first review is published only with `firstReviewTimes`, and never in a
  private repo's own row; a group whose only active repo is private shows that repo's, so with them on, a named or
  `everything` repo no longer keeps such a group from waiting.

The rule lives in `packages/core/src/publish/exposure.ts`, and `publish()` (`publish.ts`) applies it. `leakTest()`
(`leak-test.ts`) checks everything a run would publish without trusting `publish()`: a text scan for names, IDs,
owners and emails, in escaped and encoded forms and as private names a card cut with "…" (`leak-text.ts`), and a shape check on the data file
(`leak-shape.ts`). The Action's `read` command calls it on every file it would publish but the dashboard's own files,
which it publishes only as exact copies of its build (`packages/action/src/dashboard.ts`), and writes nothing if it
finds a problem. The Linguist list is in `packages/core/src/languages/`, and `extract-linguist.ts` there says how to update it.

**Contributions elsewhere.** Work in private repos no source can read (another org's, say) can still count, as a daily
total with no type, repo or owner: the data file's `elsewhere` holds, for each UTC day of the past year, the user's
contributions GitHub's contribution calendar counts in private repos. GitHub gives these only while the user's profile
shows private contributions (its "Include private contributions on my profile" setting), and counts them by whole UTC
days, so they don't follow the file's time zone. Asked with a fine-grained token, GitHub's count holds every private
contribution, whatever the token can read; in a check, an App installation's count was much smaller, seemingly leaving
out the private repos it reads. Either way it's work no source reads when no repo the sources read is private, so
Tallied publishes it only then, and otherwise leaves it out and says so in the job summary
(`packages/source-github/src/api/elsewhere.ts`). With
sources that read public repos only, an owner's private repos the App install or fine-grained token leaves out count
here, unnamed. The figure is GitHub's own and may differ from Tallied's counts. Turning it on waits for an approving
run, like the Split card's; from that run on, every run where no repo the sources read is private publishes it.

## Cards: escaping and the card check

What each card setting does for users, with examples, is in "Make it yours" above; this section covers how cards are
built and checked.

Cards hold outside text (logins, repo and language names, labels) and, later, a user's own CSS, so
`packages/render-cards` has two guards:

- **Escaping** (`packages/render-cards/src/escape.ts`): outside text goes into a card only through `escapeText` or
  `escapeAttribute`, so it shows as text and never as markup.
- **The card check** (`checkCard`, in `packages/render-cards/src/check/`): reads a card the way a browser would and
  refuses anything not on its lists (`check/allow.ts` and `check/allow-css.ts`; each value's grammar is in the
  file that reads it, as `check/allow.ts` says). No card can run script, load anything from outside itself, link
  anywhere, or react to what the viewer does; it can follow their color scheme, motion and contrast settings, and
  its animations start only on load or on a timer. What ships is the checked card written back out, never the
  input. A user's own CSS is also checked on its own first (`checkUserCss`), and may not declare fonts or set
  `direction` or `unicode-bidi`. A violation
  gives only its rule and a line, so the report can't leak the text.

Cards can't use CSS custom properties, so `renderCard` resolves design tokens when it renders: for the card's preset
and mode, each color role becomes a class with plain values, restated under `prefers-color-scheme: dark` when the card
follows the reader, and the border takes its contrast role under `prefers-contrast: more`
(`packages/render-cards/src/card/theme.ts`). The check reads cards as standalone SVG, the
way an `<img>` loads them; a page that inlined cards in its own HTML would first need user CSS scoped to the card,
and ids made unique to it, since the page resolves selectors, `url(#id)` and `aria-labelledby` across the whole
document.

The injection test, `packages/render-cards/src/injection.test.ts`, says in its header what it runs.

Cards embed their faces as subsets: only the characters a card draws, at one weight, under a neutral name such as
`f1` (`packages/render-cards/src/fonts/`). The fonts, their licenses and where they come from are in
`packages/render-cards/fonts/README.md`; fonts for other scripts (Arabic, Hebrew, Chinese, Japanese, Korean and
emoji) are downloaded only when a card's text needs them and the renderer is given a source for them, and are checked
against their pinned size and SHA-256 before use. Card text is measured with HarfBuzz's shaper and cut with "…" when it doesn't
fit; `packages/render-cards/src/text/measure.ts` holds the rules. Each line of card text is its own bidi paragraph
(`unicode-bidi: plaintext`, in `Line`), so a line that is a right-to-left name reads in order with its "…" on its left,
and one line can't reorder another; a name that shares a line with other text is an isolated part of it (`LinePart`),
fitted to the width the other parts leave, so its digits and punctuation can't reorder that text. Bidi control characters are removed from all card text, and paragraph separators
become spaces. Tests render every preset at both widths with long names, Chinese, Japanese, Korean, emoji, Arabic,
Hebrew and mixed text, and check that each line fits as measured, with the fonts the card embeds, and that the card
passes the card check; how lines draw was checked by hand in Chromium. A card's `<desc>` and alt text have no language
set, so a screen reader reads names in other scripts in the page's language.

Cards are written in TSX and rendered to SVG by `renderCard` (`packages/render-cards/src/card/render.tsx`), through
Tallied's own small JSX runtime (`packages/render-cards/src/jsx/`), which builds strings only and escapes every text and
attribute value as it builds them. Every card goes through the card check before it's returned. The profile card (`packages/render-cards/src/cards/profile.tsx`)
draws figures that core works out from the data file over the past year (`packages/core/src/cards/profile.ts`), with up
to three trophies (`packages/core/src/trophies/`, picked in `tallied.yml` under `cards.trophies`, or the highest levels);
its commit total skips merges, as the Commit style card and the Committed trophy do. Once contributions elsewhere
are published, a card over all groups shows the past year's total (a pill in Signal, the meta line in Instrument and Ledger) and its
streak counts their days; trophies count only the work the run reads.
The Languages card (`packages/render-cards/src/cards/languages.tsx`) draws each language's share of lines changed
and how many lines that is, and the Activity card (`packages/render-cards/src/cards/activity.tsx`) draws the year as
a tally, each week's active days as strokes with every fifth striking the four before it, with the streaks. Days
active only in contributions elsewhere count as active days and in the streaks, and are drawn dashed, after the
week's other strokes; a card for one group or repo leaves them out. They're UTC days, so near midnight one may land a
day apart from your time zone's. The
Rhythm card (`packages/render-cards/src/cards/rhythm.tsx`) draws commits by hour and by weekday, merges included, with
the busiest of each, and coding sessions with their average length; the Pull requests card
(`packages/render-cards/src/cards/pull-requests.tsx`) draws PRs merged and closed, the reviews given, and median times.
PR times are kept only in ranges, so a median shows as its range's upper end ("< 24 h", or "30 d+" for the last range),
and the wait figure is the median wait for a first review where `firstReviewTimes` publishes it, otherwise the user's
own review response. The Commit style card (`packages/render-cards/src/cards/commit-style.tsx`) draws the typical
commit's size, the four most common Conventional Commit types with the rest as Other, how many messages follow
Conventional Commits, the median subject length and the share of small commits, merges skipped; sizes and subject lengths are kept only
in ranges too, so they show as "< 50". The Projects card (`packages/render-cards/src/cards/projects.tsx`) draws how
many public and named repos had activity in the year, how many of those are active or quiet (no activity of the user's
in the last 180 days), stars, followers, releases and test share, and, wide, the top three public repos by stars; a private
repo is never listed by name. The Split card (`packages/render-cards/src/cards/split.tsx`) draws where the work went,
public against private, for every user with no setting, from the first run its owner approves (the widening gate
below; until then it isn't drawn, and the job summary lists it as waiting): the public share of commits; lines changed, PRs merged, reviews
given and the top language on each side; and commits by hour on each side, each chart naming its busiest hours. Its
commits skip merges and its commits by hour include them, as on the Commit style and Rhythm cards. The data file keeps
no split of its own: every repo it lists as public has rows of its own, so the public side adds those up and the
private side is the totals less them (`packages/core/src/cards/split.ts`). Private repos count as private, named or
not, and so do the public repos that count like private ones (the `named.owners` rule above). That's exact for everything a row adds up but
not for sessions, which run across repos, so the card leaves them out. The private side never names a repo; with one
private repo, its activity is drawn as "private". Core works out
every card's figures (`packages/core/src/cards/`). The Activity, Rhythm and Split cards name the time zone they count in, or
UTC while `tallied.yml` sets none. A card's look is seven settings under `cards` in `tallied.yml`, in any combination: `layout` (`signal`, the default,
with a hero number; `instrument`, a grid of figures; `ledger`, ruled rows of labels and figures; each card draws all
three, the pieces they share in `packages/render-cards/src/cards/shared/`), `preset` (any of the twelve, `signal` by default) and `mode` (`auto`, the
default, follows the reader's light or dark scheme; `light` or `dark` fixes it). Each layout also has its own corner radius.
`languageColors` says where language colors come from: `language` draws each language in its own color, its logo's
main color where the logo is drawn in its own colors and otherwise the color GitHub gives it (Linguist's, kept with
the language list in `packages/core/src/languages/`), fitted to the card so its bar segment reaches 3:1 in each mode
and kept apart from the card's other languages where a color allows (a language too close to one already taken tries
its logo's other colors, then GitHub's, then a free chart color; a language with no color of its own, and Other, take
chart colors; `packages/render-cards/src/cards/shared/language-colors.ts`);
`preset` takes the preset's chart colors. Left out, Monochrome and High contrast take `preset`, so their palettes stay
theirs, and every other preset takes `language`. `languageMarks` says what marks each language: `logo`, the default,
its logo where it has one, or `square`, a square in its color in the logo's place. `languageLogos` says how logos
whose owners ask that they not be recolored are drawn: `respect`, the default, draws each in its own colors, except on
a card that takes its preset's colors, which draws it in black or white (below), and `recolor` tints every logo in its
language's color, against some owners' rules (but see below for one a licence keeps unaltered). `languageColorOverrides` picks a
color (`#rrggbb`) for any language, by its Linguist name or `Other` (a language in a Linguist group by its group's name, such as `TypeScript` for TSX), used in place of the one the card would pick under
either source and fitted the same way, with the language's logo tinted in it so the legend shows it; the card's other
languages, Other included, keep apart from it where a color allows (under `preset`, by passing over chart colors too
close to it), and leaving a language out restores its default color.

`cards.scoped` lists extra cards, up to 20, each any of these seven cards (`profile`, `languages`, `activity`, `rhythm`,
`pull-requests`, `commit-style`, `projects`; the Split card isn't one) counting one group, by the label `groups` gives it (or `All` when `groups`
lists none), or one repo: a public repo as `owner/name`, or a private repo in `named.repos` by its node ID, as
`tallied.yml` names private repos everywhere. A private repo with no name, or with an anonymous row, never gets a card,
and a public repo collected as private can't either (`packages/core/src/cards/scope.ts`); the run reports a private repo
given there by name, and a hidden public repo given by node ID, as it does in a group's `repos`. A scoped card names its
group or repo in its title (the profile card, whose title has the login, beside its hero number), at the start of its
meta line ("Only the Work group") and of its alt text, and leaves out what only the whole account has: trophies,
followers, the repo count and the top repos list. Projects for one repo shows the repo's state in words (Active, Quiet,
or No activity) with its stars, releases and test share; for a group, only releases and test share, since repos aren't
counted by group. The usual cards stay as they are.

A run draws the cards in the look these settings set ("The Action" → **Cards**).

## The Action

`action.yml` runs `packages/action/dist/index.js` on the runner's own Node 24: one JavaScript file, with no container,
no browser and nothing installed at run time. It reads the fonts it keeps from `packages/render-cards/fonts/` in the
Action's checkout, and may download fonts for other scripts (see **Cards** below). A user's workflow (`template/.github/workflows/tallied.yml`, which sets
each job's permissions) calls it pinned to a commit SHA, once per job, so each job holds only what it needs:

- `read` holds the source tokens and can only read. `command: read` reads the config and the deployed baseline,
  applies the widening gate, collects from the sources the approved config lists, publishes, draws the cards, and runs
  the leak test, the card check and the data file's size limit; the job uploads the files only if all pass.
- `write` commits the checked files to the orphan `tallied` branch (`command: write`), only when something changed,
  with the Actions bot's address.
- `pages` deploys the checked files to GitHub Pages, and `keepalive` re-enables the workflow on each scheduled wake that
  publishes, and the freshness alarm (below) when GitHub paused it for inactivity.

From its v0.9.0 pin, the template's workflow wakes every hour, and a first job decides whether this wake publishes:
`command: due` sets the step output `due` to `true` when `tallied.yml`'s `schedule.hour` (in its `timezone`) came
within the last three hours and the site hasn't published since, and on any run not started by the schedule
(`packages/action/src/due.ts`). With nothing published, a site it can't read or a file dated in the future, the same
three hours decide, and with a `tallied.yml` it can't read or would refuse, the default hour in UTC does, so the read
job runs and says why, a few times a day rather than every hour. The job checks out only `tallied.yml` and has the
workflow's token (`contents: read` for `tallied.yml` and `pages: read`), no source token, so a wake that isn't due
never makes one.

Another command, `command: freshness`, is for an alarm workflow beside that one: with the workflow's token (`pages:
read` only), it finds the repo's Pages site as `read` finds its baseline, and fails when the site's `tallied.json` was
published more than 36 hours ago (`MAX_HOURS` in `packages/action/src/age.ts`), is dated in the future, can't be read,
or isn't there yet (`packages/action/src/freshness.ts`). It needs no `out-dir` and writes no files, only the job
summary when it fails. A failed scheduled
run makes GitHub email whoever last changed the alarm workflow's schedule, so a daily run that stops quietly, turned off
by hand or failing where nobody looks, gets noticed. The template carries one, `template/.github/workflows/freshness.yml`; the template's guide
describes it under "Keeping it safe".

Living in the same repo, it can't catch what stops both workflows: a stolen sign-in token with Actions write turning
them off, or GitHub's 60-day pause for quiet repos if the keepalive doesn't prevent it (GitHub doesn't document
that re-enabling resets the pause). A
check from another repo catches both: `packages/action/scripts/freshness.ts` with `packages/action/src/age.ts` beside it
at the same paths (the script imports it), run on a schedule from a repo of your own and pointed at your site, as this
repo's `.github/workflows/freshness.yml` does for its maintainer's site with a sparse checkout of those two files. That
repo's schedule pauses after 60 quiet days too.

Problems are reported by rule and place, never by the text that matched. Private names, owners and IDs are registered
with the runner as secrets before anything about the run is logged, so the log masks them (`packages/action/src/mask.ts`
says which, and why very short ones aren't). On a public repo, anyone can read the log. Each source's token (the run App's
installation token for that source's owner, or a fine-grained token for one owner, such as an org's under its token policy:
`packages/source-github/src/api/source.ts`),
`<secret>_OWNER` when set and `TALLIED_EMAILS` are masked in the log too (except very short ones, as above), and
`TALLIED_FINGERPRINT_KEY` at any length.
`TALLIED_EMAILS` is optional: a commit counts as yours when GitHub attributes it to your account (its author address is
one you verified on GitHub; `packages/source-github/src/api/attributed.ts`), or when its author or a co-author uses your
GitHub noreply address or an address in `TALLIED_EMAILS`. List addresses you commit with that aren't verified on your
account, and any you're credited with as a co-author, since GitHub's attribution covers a commit's author only. They're
also the addresses the leak test scans for: Tallied never writes a commit's address to any output, but without
`TALLIED_EMAILS` that check has none of yours to look for. The rules
for which commits and lines will count are in the header of `packages/source-github/src/git/count.ts`, and how a
source's owner, repos, releases, followers, PRs, reviews and issues are read from GitHub's API is in the headers under
`packages/source-github/src/api/`; which repos count in which group, and which are cloned, is in the header of
`packages/source-github/src/collect.ts`.

**The widening gate** (`packages/core/src/publish/widening.ts`, whose header lists the widening changes). A widening
change is published only on a new run (never a re-run) the owner of the Tallied repo starts by hand
on the default branch with the workflow's "Approve waiting changes" box ticked (`packages/action/src/approval.ts`). The
approved settings are the `settings` of the `tallied.json` deployed to Pages, which the `read` job finds through the
Pages API (`baseline.ts`, with `pages: read`) and reads as untrusted input: it can only narrow the config, never add to
it. Its anonymous row numbers also hold `tallied.yml` to them (`packages/core/src/publish/numbers.ts`), so a file
someone else deployed could stop every run, approved ones too; the run then says the numbers come from the deployed
file. To get past it, protect the Pages site, add every number the refusal names to `private.retiredNumbers`, and
give a new number to each of your rows it names. Then start a run with "Approve waiting changes" ticked: its publish
replaces the file and brings back anything the forged file held back.
Until a change is approved, each run publishes with the config narrowed to the approved settings and lists what's
waiting in its job summary, by its place in `tallied.yml` (the Split card, which has no setting, by `/cards`), never
by an ID or login. A first setup, with no Pages site or
no `tallied.json` yet, has nothing approved, so it collects nothing until its owner approves the sources. A baseline
that exists but can't be read stops any run without approval, so a passing failure never resets what was approved.
Approval is only as safe as the default branch and the Pages site; `template/README.md` says how to protect both.

**Cards** (`packages/action/src/draw-cards.ts`). Each run draws the seven cards, each extra card in `cards.scoped` and,
once its first publish is approved (the widening gate above), the Split card from the data file it just made, at both widths, in the look `tallied.yml` sets, and publishes them
beside `tallied.json`: `cards/<card>.svg` (830 px) and `cards/<card>-narrow.svg` (410 px), `cards/split.svg`, and
`cards/<card>-<n>.svg` for the nth entry in `cards.scoped`, so no group label or repo name goes into a path. An entry
that repeats an earlier one (the same repo given once as owner/name and once by node ID) isn't drawn again, and the job
summary names it by its place in `cards.scoped`. Each trophy's tile goes to `cards/trophies/<id>.svg`, at the narrow
width tiles are drawn at, earned or not and at the level the data file earns (core's `trophies()`; a trophy a setting
holds back is drawn at level 0), for the dashboard's Trophies tab; the snippet leaves them out.
`cards/README.md`, also at the end of the job summary, is the snippet to paste into a README: an `<img>` of every wide
card, loaded from the Pages site, with its alt text. `cards/look.json` holds the card settings the cards were drawn with
(the look, the language settings, the profile card's trophy picks and login; never `cards.scoped`), for the dashboard's
Card studio, which draws the same cards in other looks ("The dashboard" below); its schema is
[`packages/core/schemas/tallied-look.schema.json`](packages/core/schemas/tallied-look.schema.json).
Every card, trophy tile and the look file goes through the leak test, as the data file does, and every card and tile
through the card check. The leak test reads each card without the fonts its renderer embedded (only those exact `data:` URLs, inside `url("…")`): their
base64 holds many short "words" by chance, any of which could match a short private name and stop every run. The card
check reads the card as published, and refuses a font from anywhere else. Fonts for other scripts are downloaded only
when a card's text needs them, from `raw.githubusercontent.com` at a pinned google/fonts commit, into a folder of the
run's own in the runner's temp folder, each checked against its size and SHA-256 (`packages/render-cards/fonts/README.md`).

The bundle is committed, with the license notices of the third-party code inside it (`dist/THIRD-PARTY-LICENSES.txt`).
Any PR that changes the Action or what it bundles runs `bun run build` and commits `dist/`; CI rebuilds `dist/` (the
bundle, the dashboard and their notices) and the dashboard's hashes, fails on any byte difference, then runs the bundle
under Node. Dependabot can't rebuild, so its PRs for any package the bundle or the dashboard holds (each named in their
`THIRD-PARTY-LICENSES.txt`, `radix-ui` as its `@radix-ui/` packages), and for `tailwindcss` and its `@tailwindcss/`
build packages, which compile `app.css`, fail CI until someone runs `bun run build` on the branch and commits. A
`harfbuzzjs` update also needs its pinned hashes in `packages/render-cards/src/fonts/harfbuzz-wasm.ts` updated. The
bundle uses Node's built-in modules only, no Bun APIs, and writes workflow commands itself
(`packages/action/src/workflow.ts`) rather than bundling the Actions toolkit and its HTTP client.

### The dashboard

Each run also publishes the dashboard (`packages/dashboard/`) at `dashboard/`, beside `tallied.json` and `cards/`: a
page built with React and Tailwind, read-only for everyone but the repo's signed-in owner. Its colors, spacing, radii, faces and type styles come only from the
token file, and its own sizes and amounts from the token file's `dashboard` group, whose description lists each. It's the same for every
user and holds no data; when someone opens it, it reads `../tallied.json` with core's own reader, shows the cards, and
takes each card's alt text from `cards/README.md`. Its Trophies tab works out each trophy's level with core's own
`trophies()` and shows the run's tile for it.

Its Card studio, at `dashboard/#studio`, draws your cards in the browser with Tallied's own renderer, from
`tallied.json` and the card settings the run drew with (`cards/look.json`), in any card, layout, preset, mode, width and
language marks. The card fills the stage at its own shape, with its scale and size above it (and a note when the look
chosen isn't published yet) and an ⓘ button for its look, file, alt text and snippet; the presets turn on an arc that
goes round, the chosen one in its own colors and display face (on a smaller screen, from a button that opens the All
presets menu), and All presets searches them by name or face; a filmstrip below shows every card in the chosen look.
Copy snippet gives an `<img>` line like those in your `cards/README.md`, for the card at the chosen width as your site
publishes it (the narrow one is `-narrow.svg`); when the chosen look isn't `tallied.yml`'s, Copy settings, in the same
button's menu, gives the lines to put under its `cards:` line that would publish it; each copy shows what it put on the
clipboard.

Settings, at `dashboard/#settings`, shows `tallied.yml` a section at a time (Sources, Privacy, Names and reviews, Groups,
Languages, Schedule and Advanced so far), then **What strangers see**: for the data file, the cards and the dashboard, what each publishes now and, with a
draft open, after you save, as Everything or Changes only. Now is what the last run published, except for what the
data file doesn't carry (repos you don't own, lines in shared commits, excluded paths), which shows `tallied.yml` as
Settings opened it from GitHub, so a merged change no run has published yet already shows there. When a repo changed visibility
since the last publish (the data file's `visibility`), a line above it says so, signed out too, with Show to list only
the rows it touches. Each change in a draft gets a mark on its control, in What strangers see, in Review and save and
in the pull request's text: **Waits for approval** for a change the draft adds that core's widening rule holds, as the run would (Privacy's
Publish how many private repos turned on, a new anonymous row, or a row's level raised past what's approved, and Names
and reviews' new owner or named repo, or first-review times turned on), **Shows more, no approval**
for Count repos you don't own turned on, an excluded path taken off, a privacy, name or review setting put back to
what's already approved, a hidden language shown again, Languages before Other raised so the cards name more, or the
smallest share named lowered, and **Shows less** for the opposite, a published anonymous row, owner or named repo
removed and a language hidden included; lines in shared commits, the time zone and the hour get none. **Privacy**
holds Private repos (always counted in totals, never named unless you list one in `named.repos`), Publish how many private repos (`private.showCount`) and
Private projects show (`private.anonymousShow`, what each "Private project N" row shows unless it sets its own), and
the **anonymous rows** (`private.anonymousRows`), each by its number with what the last publish showed for it and its
level, where Default follows the rows' level. Signed in, each row shows its node ID, its level and Remove; **Add row**
takes a private repo's ID and gives it the next number, past every one a row, the retired list or the last publish has
used. Remove retires a published row's number in `private.retiredNumbers` in the same edit, and keeps the row struck
through, with Restore, until you save; a row the site never published goes without retiring anything. Settings checks
an ID's form and that it isn't already a row or a named repo, not that the repo exists, since it never reads a private
repo: beside the field is a `gh repo list` command, with your login, that lists your private repos and their IDs, which
you run yourself. A draft that reuses or drops a number the last publish showed, as a file edited by hand can, is a
problem Save waits on, and Approve and run says the run would refuse it. Signed out, the page shows the rows by number
only, never an ID: the IDs are still in `tallied.yml` and `tallied.json`, where they lead to a repo only for someone
with access to it. **Names and reviews** holds Owners shown by name (`named.owners`), Private repos shown by name
(`named.repos`) and Publish first-review times (`firstReviewTimes`). Signed in, **Add owner** takes a login, which
Settings asks GitHub about once typing pauses (your sign-in token, sent only to `api.github.com`); Add waits for that
answer, so a login GitHub says has no account is refused, as are one already listed and your own, whose public repos
always show by name. One GitHub couldn't be asked about can still be added: the run checks only a login's form, and
holds a new owner for a run you approve. **Add repo** takes a private repo's ID,
checked by form, and refuses one that's an anonymous row, since a repo is either named or anonymous. `tallied.json`
lists a named repo by name and its approved settings by ID, with nothing pairing the two, so signed in Settings lists
named repos by ID with the names the last publish showed listed below them, and signed out by those names only.
**Groups** holds the groups (`groups`), each with its own row in the data file: a list beside one panel, the selected
group's, on a phone below the list. Signed in, a group's panel edits its label, ticks its sources, adds a public repo
by owner/name, which Settings asks GitHub about (your sign-in token, sent only to `api.github.com`) and adds only once
GitHub says it's a public repo, since `tallied.yml` is public, or a private repo by its ID, with the `gh repo list` command beside it, and
sets the group's own Count repos you don't own, which needs a source in the group. Renaming a group takes the extra
cards that count it along (`cards.scoped`), and Remove group asks first, saying how many of those cards go with it;
the last group can't go. **Add a group** starts one with your first source, since the run refuses a group with no
sources and no repos, and writes All out first while the file lists no groups. A group added, or a source or repo
added to one, shows more, and the opposite shows less. Two cases wait for approval: a group approved with its one
private repo and then renamed, since the approval holds the label, and a group whose one repo, by its ID, is new to it,
which the run holds if that repo is private and active. A group the last run held (`heldGroups`) says so, with a link
to Approve and run, which lists it as waiting; the Overview names it too, for anyone. Signed out, the section shows each
group's label and the commits the last publish counted for it, never a repo's ID or which repos a group holds.
**Languages** holds Languages before Other (`languages.top`), the Smallest share named (`languages.minShare`) and the
languages the cards and the dashboard keep off by name (`languages.hide`). Signed in, it lists the last publish's
languages over the past year, the top 10 by share of lines changed (Show all lists the rest), each with a checkbox
ticked while the cards may name it, its share, and where the cards put it: named, or counted in Other for its share or
for want of room. Unticking one hides it, and the hidden languages the year doesn't have are listed apart with Stop
hiding; a preview names what the Languages card would show. Languages before Other past the cards' room
([Languages](#languages)) names no more. None of it waits for approval: `tallied.json` keeps every language. Signed out,
it shows what `cards/look.json` says the cards name.
**Where it shows**, beside a mark, says what the change does in each output, in a popover or, below the wide
breakpoint, a sheet. Marks name a setting by its place, never by a node ID or a private repo's name.
Signed out, it's read-only: what your site publishes, with what it doesn't publish (repos you don't own, lines in
shared commits, excluded paths) marked so, and nothing a visitor brings can change it. Signed in
([The sign-in Worker](#the-sign-in-worker)), it reads your real `tallied.yml` from GitHub into a draft: each edit goes
through core's `editConfig`, which changes a field and keeps the rest of the file's comments, key order, quoting,
indentation and line endings, and is checked by `readConfig`, the reader the run uses. The draft, with each edit
before it, is kept in that tab's session storage, so a reload opens it again without reading GitHub; **Undo** steps
back one edit at a time until you save. **Discard** shows once there's something to discard, and
reads the file again; Discard, signing out or a new sign-in drops the kept draft. Where the screen is wide and tall
enough, the heading, its buttons and the section list stay put and only the open section scrolls. **Review and save** has two tabs, with **Back to editing** and **Save as pull request** beside Discard so
they stay in view where Settings fits the window. **Changes** says what changes in words, by Settings' own names
("Time zone America/New_York → Europe/Berlin"), each with its mark beside it, and each change that waits for approval
by its place, then what each mark means. **Lines of tallied.yml** shows the lines: only
the changes with a few lines around them, or the whole file; in one column or, on a wide screen, side by side; with only
the words that changed marked within a changed line. The pull request lists the marked changes under "Waits for
approval after merge", "Shows more on the next run" and "Shows less on the next run". **Save as pull
request** commits the draft to a new `tallied-settings-…` branch and opens a pull
request, which you merge on GitHub; the run uses it from then. Settings is its own script, `settings.js`, with the YAML
library, loaded only when it opens or when the Overview or Help opens while you're signed in (it also holds the
Overview's Approve and run and Help's read of `tallied.yml`), and
`controls.js` holds the menus and popovers it shares with the Card studio.

The header's Background menu, on every page, puts a background behind the dashboard. CRT warp is the default; the others
are Shape waves (Tallied's own), Pixel blast, Faulty terminal and the page's glow, which is still and costs nothing (the
menu says so, as the way to stop the motion). The animated ones take the studio's chosen preset's colors (elsewhere,
your published look's). CRT warp, Pixel blast and Faulty terminal come from [React
Bits](https://github.com/DavidHDev/react-bits), vendored unchanged below a header naming their source, under its MIT +
Commons Clause license in `packages/dashboard/src/backgrounds/react-bits/`. None follows the pointer, and each keeps
still with reduced motion. Beside it, the Theme menu shows the page in the system's scheme, or always light or dark. The
browser remembers both picks. Before them, the `?` opens Help (`dashboard/#help`): a reference in seven topics
(schedule, cost, Settings and approvals, your numbers, privacy, cards and troubleshooting), with search, an "I want to"
filter and "Only my setup". It's tied to your page: a status strip says when it last published and, once you're signed
in, when it next does and what waits for your approval, and "On your page" lines say how an answer applies to yours.
It reads `tallied.json`, and `tallied.yml` once you sign in, but opens with its general text when it can't. Where
the screen is roomy and tall enough, its contents, the topic and its outline each scroll on their own. Help is its own
script, `help.js`, loaded when it opens. The animated backgrounds are their own script, `backdrop.js`, fetched the first time one
is shown, so never with the glow picked from the start.

The studio is its own script, `studio.js`, which the page loads only when the studio opens (the renderer and HarfBuzz
are under 2 MB). Each run also publishes every font render-cards ships, at `dashboard/fonts/<sha256>.txt` in base64
(about 4.9 MB), and the studio fetches only the chosen preset's. The language logos aren't in the script: each is its
own file, `dashboard/logos/<sha256>.json`, and a run publishes only those of the languages your `tallied.json` names,
so your site carries no logo for a language your data doesn't have. The studio fetches those once. It checks every
font and logo against its recorded SHA-256 before use. On a github.io site, the look file's login must be the site's
owner. The studio doesn't download the fonts a run uses for other scripts, and its cards need none: they show names
in ASCII (Linguist's language names, GitHub's repo names and logins) and Tallied's own words and signs (such as ·, —
and the ™ some logos ask for), which every preset's faces draw.

The dashboard loads nothing from anywhere but the site itself: its fonts are embedded or fetched from the site, and
its Content-Security-Policy allows only the site's own files, plus requests to `https://api.github.com`, where a
signed-in owner's Settings and Help read `tallied.yml`, and Settings saves it as a pull request. It also allows `'wasm-unsafe-eval'`, so the studio can compile
HarfBuzz's WebAssembly, which ships inside `studio.js`, and `blob:` images, the cards the studio draws. Its files are
built into
`packages/action/dist/dashboard/`, with their own license notices, and `bun run build` records each file's SHA-256 in
`packages/action/src/dashboard-files.json`, which the bundle carries (`packages/action/src/dashboard.ts`). One of
them, `site-index.html`, is published at the site's root as `index.html` instead: it sends the site's own address to
`dashboard/`, with a link for a browser that doesn't follow the redirect.

GitHub Pages lets a browser keep a file for up to ten minutes, so the dashboard asks for what it might otherwise mix
across releases or runs by a version in the address, which Pages ignores. `index.html` loads its scripts as `app.js?v=…`,
and every script imports the others the same way, by its build's version, and it loads its style sheets and icon by a
version of their own, so a file the browser kept from one release is never reused for another's address. Pages still
serves whatever file is live, so a page from before a release (left open, or kept by the browser for up to ten
minutes) can load a newer script it hadn't fetched yet; a reload sets it right. The
cards and trophy tiles are asked for by the data file's `generatedAt`, so after a publish the page shows the cards
that run drew beside the figures it worked out. The files that change with each run (`tallied.json`,
`cards/look.json`, `cards/README.md`, `sign-in.json`) are checked with GitHub on every load, and the fonts and logos are
named by their SHA-256, so a kept copy is always the right one. The addresses a README links to stay as they are.

Its browser tests (`packages/dashboard/e2e/`, `bun run e2e`) run Playwright in the installed Chrome against the built
page, on a local copy of a Pages site: the figures, the stat deck's keyboard, focus and buttons, the Split tab, the
Trophies tab's tiles and filters, the site's own address opening the dashboard, the Card studio drawing cards, stepping
and searching its presets (drawing only where a quick run of steps stops), copying a card's line and its settings, its
filmstrip (and a picture that can't be drawn), fitting a desktop window, the Background and Theme menus (and every
background holding still with reduced motion), loading its script only when it opens, fetching only your languages'
logos, and saying so when a card can't be drawn or its script can't load, Settings' read-only view (nothing to open or
paste, the widths, its script loaded only there and a fallback when it can't load), signing in to Settings (on a fake
`github.io` address with GitHub mocked: no Sign in without a Worker, none kept in a framed page, a page opened by
another or a browser that blocks storage (which says why it can't sign in), Sign in leaving with a one-time code the
tab keeps, no token taken from a sign-in the tab didn't start, the draft, its edits, the draft and Undo kept through
a reload (and dropped by Discard, Sign out, an ended sign-in or a new one), Settings fitting a wide window,
GitHub's failures, Sign out with the answers that come back after it, and Review and save: offered only for a changed
draft the run would take, Discard only with something to discard, the changes in words and marked word by word, the
whole file and side by side, one column and wrapped on a phone, saving as a pull request on a new branch, refusing a file changed on GitHub
since it opened, a sign-in that ends while saving, a step that fails (removing the branch it made), one save at a time,
the saved pull request and a save under way kept across pages, a save that fails after Sign out, Discard while
reviewing, Back to editing, the changed lines reachable by keyboard, and focus as each ends), Settings' marks (on the
control, 28px tall, Where it shows as a popover that Escape closes and as a sheet on a phone that keeps focus until
Done, the pull request's text by mark, and each change's mark in Review and save's Changes tab, whose two tabs a
keyboard moves between) and What strangers see (its tabs by keyboard, Changes only, read-only and
free of node IDs signed out, and the visibility line with Show), Privacy's anonymous rows (adding by ID at the next
number, an ID refused for its form or as a row already and the same refusal read again, a row's level marked on its
own line, Remove and Restore with their focus, saving, the command copied or selected, signed out with no node ID in
the page, on a phone, and a dropped number as a problem), Names and reviews (an owner checked on GitHub with the
sign-in token only once typing pauses, Add waiting for that answer, an unknown login, your own and one already
listed refused, a login GitHub can't answer about still added, a named repo by ID and an anonymous row
refused, first-review times, their marks, What strangers see's counts, saving with places only in the pull request's
text, signed out with no node ID, and on a phone), Languages (hiding a language with its Shows less mark and the
preview, ticking a hidden one again with its Shows more mark, Show all and back, Stop hiding with its focus, the two
numbers with a value the field can't read and one the run refuses, Undo, no languages yet, Review and save's list,
signed out from `cards/look.json`, hidden languages left out, or without it, nothing running past the window from
320 to 1440 px, and axe in light and dark), Groups (a held group with its link, renaming one approved with one
private repo with its mark and its extra card, a label the run refuses said at the field and Undo, a source ticked,
a repo by name not found, private, unanswered or unreachable and refused, and public and added, a repo removed with
its focus, the group's own count, a new group with its first source, focus and What strangers see's totals, adding
the first group with All written out, Remove asked with its extra cards, kept by Escape or Keep with its focus and
then done, a new group with one repo by ID marked as waiting, Review and save's list with no ID and no false rename,
signed out with no ID and the Overview's line with axe, Approve and run listing the held group, nothing running past
the window from 320 to 1440 px, and axe in light and dark), Approve and run on the
Overview (nothing for a visitor or with nothing waiting, the waiting list, starting the run on the default branch and
following it to its result, a start with no run to follow, a refused start, nothing started when `tallied.yml`
changed, a file it can't read or the run would refuse, a sign-in that ends while starting or following (and saying
so), `tallied.json` unreadable after the run, focus, and the widths), Help (its topics, search, the "I want to"
filter, the glide to a section and its focus, the status strip signed out and in, a `tallied.yml` it can't read or a
sign-in GitHub refuses, a link to a section the filters hide, its columns fitting a roomy window, and what a screen reader hears: each name
once and the status strip's facts apart), the page's title and focus as it changes, alt
texts, the problem states, the layout from 320 to 1440 px, light and dark, the accessibility checks (an
[axe](https://github.com/dequelabs/axe-core) scan against WCAG 2.2 AA on every page and the Trophies tab from a phone to
a desktop, on the problem states, and signed in on Settings, the waiting list, the Card studio and Help; a focus
outline at least 2px wide at every stop Tab reaches; every button, link, tab, switch and field on the page, and the
items in the Background and Theme menus and Schedule's list pickers, at least 24px tall on a wide screen, signed out and
in Settings (links in a sentence and the presets wheel's turning rows aside); 200% zoom; and nothing animating with
reduced motion, the menus and the presets' popover included), and no console errors (security-policy violations
included). CI runs them on every PR.

A run publishes a dashboard file only when it matches its recorded SHA-256 byte for byte; if any is missing or changed,
the run publishes no dashboard and says so in a warning, and the rest of the run goes on. The leak test skips those
exact copies: their minified code holds thousands of ordinary words, any of which could match a short private repo
name ("api", "web") and stop every run, and since they hold no data, there's nothing private in them to find. The root
page names `dashboard/`, so a private repo named `dashboard` would stop every run too. Any other file under
`dashboard/` or at the root, or a changed copy, is scanned like every other file.

### The sign-in Worker

Signing in lets the repo's owner edit Settings from the dashboard, from v0.6.0; earlier releases publish no
`sign-in.json` and offer no Sign in. `packages/worker/` is a Cloudflare Worker each
user deploys to their own account (the setup command does it), with their own sign-in GitHub App installed only on
their Tallied repo. A
browser can't swap GitHub's sign-in code for a token itself (GitHub's token endpoint doesn't answer browsers), so the
Worker does, and gives the token only to the repo's owner, matched by numeric user ID; anyone else is refused and the
Worker asks GitHub to revoke their token. It stores nothing about anyone and has no dependencies, and its tests run
with `bun test`. How it works, step by step, is in the header of `packages/worker/src/worker.ts`.

A run that publishes the dashboard also publishes `dashboard/sign-in.json` beside it, with the Worker's address when
the repository variable `TALLIED_SIGN_IN_URL` names one: a plain `https` address of just a scheme and a host, up to
200 characters, such as `https://tallied-sign-in-stats.<subdomain>.workers.dev`. The template's workflow passes the variable to
the Action. Unset, the file holds an empty object, `{}`, and the dashboard offers no Sign in; any other value is a
warning in that run, and the file holds `{}` too.

Settings shows **Sign in to edit** where the file names a Worker. It makes a one-time code, keeps it in that tab and
sends it to the Worker, which signs it into its sign-in cookie and sends the browser back with the code and GitHub's
token in the address's fragment, which never reaches a server; the dashboard takes it out of the address bar at once
and keeps it in that tab's session storage (a duplicated tab gets a copy) until it expires (at most 8 hours), never
in a page that's framed or was opened by another page, and only when the code is the one the tab kept, so a link
carrying someone else's token signs nobody in. A browser that blocks storage for the site can't keep the code, so
it can't sign in there; Settings says so. Signed in, Settings reads `tallied.yml` from the repo's
default branch through GitHub's API and opens it as a draft, checked as the run checks it. Save reads the file again
first and refuses if it changed on GitHub since it was opened, so it never undoes someone else's edit; then it makes
a branch, commits the draft to it and opens a pull request, deleting the branch again if a later step fails (or,
when that fails too, naming it so you can delete it). The sign-in App needs Contents and Pull requests write on
the repo for that, and Metadata read. Sign out forgets the token in that tab, and the draft kept beside it; the token still works at GitHub until it
expires, at most 8 hours, and a save already under way still finishes and opens its pull request. Settings knows the repo only on a `github.io` address.

Signed in, the Overview also lists the changes in your default branch's `tallied.yml` that wait for your approval
([Approving changes](template/README.md#approving-changes)), worked out as the run does against the approved settings
in your published `tallied.json`, plus each group the last run held (`heldGroups`) that `tallied.yml` still lists; with
nothing waiting it shows nothing. **Approve and run** reads `tallied.yml` again
and starts nothing if it changed since the list was made; otherwise it starts the workflow on the default branch with
**Approve waiting changes** ticked, as the Actions tab would. That run approves because you started it, and approves
`tallied.yml` as it stands when it starts, so a change merged in the seconds between the check and the start is
approved too. The page then follows the run and, once it succeeds, reads `tallied.json` again to say whether the
changes were published (when GitHub gives the run's ID; otherwise it links to the runs). Approve and run needs the
sign-in App to have Actions write (from v0.7.0); without it, GitHub refuses and the page says so, and you approve from
the Actions tab instead.

What the page can't guard against:

- Every Pages site on your account shares the `<you>.github.io` origin, so a script on any of them could read the
  token from that tab, and Settings' draft kept beside it, or start a sign-in of its own and read the token it brings
  back. Sign-in is only as safe as
  every Pages site on your account.
- The browser loaded the address with the token in it, so its own history may keep that address until you clear it.

Each token reaches only the one repo the sign-in App is installed on, and only for its 8 hours, but there it can write
the repo's contents and pull requests, as Save does. So a stolen token could, within those hours, among other things:

- open and merge a pull request that changes `tallied.yml` or any other file outside `.github/workflows/`, even where
  your default branch requires one (the template's README, "Lock it down");
- start an approving run, if the sign-in App has Actions write: everything waiting in `tallied.yml` is then published,
  a change the token merged itself included. With Actions write, the approval gate no longer protects you from a
  stolen token: leave that permission off if you'd rather approve only from the Actions tab;
- with Actions write, also turn the workflow off, so nothing publishes until you turn it on again in the Actions tab
  (its schedule can't turn itself back on); and re-run, cancel or delete runs, their logs, artifacts and caches;
- push commits to `tallied` and other branches. They don't reach your site, since no run publishes from `tallied`,
  and the next run that succeeds replaces the branch's files, but they stay in its history, which anyone who can see
  the repo can read. Where a branch isn't locked down ("Lock it down"), it could also force-push or delete it.

The next daily run then publishes, without your approval, every part of a merged `tallied.yml` that the approval gate
doesn't hold back ([Approving changes](template/README.md#approving-changes)). That includes:

- hiding rows, regrouping and dropping a source, and settings such as `timezone` and the cards' look;
- public repos by name, added by turning `countReposYouDontOwn` on or by listing them in a group's `repos`;
- a group whose only active repo is private, in the cases
  [Private work](#private-work-whats-published-and-the-leak-test) says don't wait for approval;
- up to 40 characters of plain text in a group's label, such as a client's name or an email you haven't listed. A label
  that is an unnamed private repo's name, or has it as a separate word (not joined to letters, digits, `-` or `_`),
  stops the run, unless that short name is a word the run publishes anyway
  ([Approving changes](template/README.md#approving-changes) has the rule); a label can still hold it in any other form,
  such as `my-secret-app` or with spaces.

A merged change a run refuses (a config problem or a leak-test stop) stops publishing until you fix it; your site stays
as it was. What the gate holds back, such as a new source or a newly named repo or owner, waits for an approving run,
which only you, or your sign-in token, can start: from the Actions tab, or with Approve and run if the sign-in App has
Actions write (which a stolen token could then use too). An approving run approves `tallied.yml` as it stands when it
starts, so check what was merged to your default branch since your last approval before you start one.

The token can't change the workflow file, since the sign-in App has no Workflows permission (don't grant it one), and it
can't publish to Pages itself, which only the run's deploy writes; with Actions write it can start a run that does.

## Design tokens

`tokens/tallied.tokens.json` is the source for every output's colors, shadows, spacing, radius, type and motion: the
shared scales, the type styles, and twelve preset themes (Signal is the default), each in light and dark. The tests in
`tokens/` check, in every preset and mode, that text and muted text reach 4.5:1 on the page and the card, as do the
accent and the pill text on its soft fill, and that the playful accent and the first four chart series reach 3:1 on
the page and the card. Which background each text role
belongs on is in the token file's `$description`. Two parts have component groups of their own: `card` (widths,
padding, radii, borders) and `dashboard` (the dashboard page's sizes, breakpoints, amounts and colors), each with a `$description` of what it sets. Spacing and sizes are in px, the unit SVG cards use; the
dashboard converts them to rem.

## Deploy

Nothing deploys from this repo. Releases are tagged ([Releasing](#releasing)), and a user's own workflow pins the
Action to a release's commit: the `uses:` comments in `template/.github/workflows/` say which release the template uses.

## Releasing

A release follows every merged fix or feature, so a site is never left waiting on one; docs, tests and chores wait
for the next. These are the Action's releases: the setup command's commits (scope `create-tallied`) don't make one,
since the command will be released on its own. While Tallied is below 1.0, a feature raises the middle number (0.6.0 to 0.7.0), a fix the last (0.6.0
to 0.6.1), and anything marked breaking with `!` (`feat!:`, `fix!:`, even `docs!:`) the middle one too. [CHANGELOG.md](CHANGELOG.md) lists each
release's changes:

1. The fix or feature PR adds its own entry to `CHANGELOG.md`, under the version it will ship as, and, when moving
   to that version asks something of a site, an "Update" heading saying what.
2. Once it's merged, `bun run release` on `main` works out that version from the commits since the latest release
   tag on GitHub and
   checks that `main` matches GitHub's, that `CHANGELOG.md` has the version's section, that CI passed on that exact
   commit, and that the tag isn't on GitHub yet. It reads git and GitHub but tags and pushes nothing; `bun run
   release --push` then makes the annotated tag, pushes it as a new tag and makes the release's GitHub page from the
   changelog section.
3. A pin PR here moves the template to the new release. A site's own workflow moves when its Dependabot opens the
   pin PR, which its config holds for two weeks after a release
   ([`template/.github/dependabot.yml`](template/.github/dependabot.yml)), or sooner when its owner moves it by hand.

Only a repo admin can create, move or delete a `v*` tag: the repo's ruleset blocks everyone else. `bun run release`
only ever creates a new tag, so it never changes what a version names; and sites pin a release by its commit's SHA,
so even a tag moved by hand can't change what they run. `bun run release --page vX.Y.Z --push` makes a missing GitHub page for a tag
that already exists, from its changelog section.

## License

[Apache-2.0](LICENSE). From [GitHub Linguist](https://github.com/github-linguist/linguist), under the MIT license in
`packages/core/src/languages/LINGUIST-LICENSE`: `packages/core/src/languages/linguist-languages.json` holds
Linguist's language names, types, colors, extensions, file names and groups, and its vendored-path patterns; `paths.ts` beside it
copies the path rules of its `generated.rb` and rewrites vendored patterns that backtrack badly (`VENDOR_REWRITES`) to
equivalent forms. The fonts in `packages/render-cards/fonts/` are under the SIL Open Font License 1.1, each family
with its `OFL.txt` (see that folder's README), and so are the Noto subsets the tests use in
`packages/render-cards/src/fonts/fixtures/`, each with its family's `OFL.txt` beside it, and the subsets of Noto Sans
Arabic, Hebrew, SC, TC, JP and KR and Noto Emoji a card embeds when its text needs them, downloaded from google/fonts
(each family's `OFL.txt` is in its folder there); HarfBuzz's subsetter and shaper, which `packages/render-cards/src/fonts/subset.ts`
and `src/text/shape.ts` inline, are under the licenses in `packages/render-cards/src/fonts/HARFBUZZ-LICENSES.txt`.
The language logos in `packages/render-cards/src/cards/language-logos.ts` come from
[Simple Icons](https://github.com/simple-icons/simple-icons) (CC0 1.0), [devicon](https://github.com/devicons/devicon)
(MIT) and [dotnet/brand](https://github.com/dotnet/brand) (CC0 1.0), and each stays its owner's trademark, used only to
name the language. Most logos are kept because their owner's published guidelines, where any were found, don't
forbid a card drawing them that way, and any licence found allows that; for many no licence was found. Some are drawn
despite a rule their owner sets that these cards don't meet (a minimum size, permission not sought, a wordmark beside
it), at the maintainer's choice; `LOGO-CREDITS.txt` names each and its rule. Emacs Lisp and fish have no logo, since theirs
are GPL artwork and the Action's bundle holds every logo: they keep the three-dot mark. Cards tint a logo in its
language's color where the owner allows it, draw it in black or white where only those are allowed, and otherwise
draw it in its own colors (the original unchanged in appearance, a one-color logo's shape in that color, or, for one
drawn despite its owner's rule, a one-color version), with any trademark symbol its owner requires after the
language's name. A logo in its own colors is drawn in both modes, however faint, since the name beside it says which
language it is. A card that takes its preset's colors (Monochrome and High contrast by default, or any preset with
`languageColors: preset`) draws such a logo as a one-color shape in black or white instead: a Simple Icons shape of the
same logo, devicon's one-color "plain" version, or the logo itself where it has one color already, each named in
`LOGO-CREDITS.txt` with the credit a card carries when it draws it. `languageLogos: recolor`, and a picked color for a
language, tint the logo's one-color shape instead (above). Drawing these logos in one color goes against some owners'
rules. Where a logo's licence, not only its owner's guidelines, forbids recoloring it (Robot Framework's), a card that
would draw it in one color or tint it draws the three-dot mark instead.
`packages/render-cards/logos/language-logos.json` lists each logo with what was found, and `LOGO-CREDITS.txt` beside
it holds the credits and licence texts; `packages/render-cards/scripts/language-logos.ts` says how to update them.
With `logo` marks, every other language keeps the three-dot mark.

Three of the dashboard's animated backgrounds, CRT warp, Pixel blast and Faulty terminal, are
[React Bits](https://github.com/DavidHDev/react-bits)' components by David Haz, kept in
`packages/dashboard/src/backgrounds/react-bits/` under their MIT + Commons Clause license (`LICENSE.md` there; the source
and commit are in `vendored.json`). That license isn't Apache-2.0: it allows them only as part of an application,
website or product, which is how the dashboard uses them, and doesn't allow selling or passing on the components
themselves, alone or in a bundle. Taking those three files elsewhere means taking that license with them.
