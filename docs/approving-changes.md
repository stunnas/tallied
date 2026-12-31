# Approving changes

**In short:** a change to `tallied.yml` that could show more of your private work waits until you approve it. Until then,
daily runs keep publishing what you approved last. Showing less never waits.

- [What waits](#what-waits)
- [What doesn't wait](#what-doesnt-wait)
- [How to approve](#how-to-approve)
- [Which runs approve](#which-runs-approve)
- [If it didn't work](#if-it-didnt-work)
- [After an update](#after-an-update)
- [How approval is remembered](#how-approval-is-remembered)
- [Names the leak test still stops](#names-the-leak-test-still-stops)

## What waits

| Change                                               | In `tallied.yml`                      |
| ---------------------------------------------------- | ------------------------------------- |
| A new source, or a source given another secret       | `sources`                             |
| A private repo shown by name                         | `named.repos`                         |
| An owner shown by name                               | `named.owners`                        |
| A new "Private project N" row                        | `private.anonymousRows`               |
| A row's `show` level raised                          | `private.anonymousRows`               |
| Saying how many private repos were counted           | `private.showCount`                   |
| Publishing how long your PRs wait for a first review | `firstReviewTimes`                    |
| The Public and private card, the first time          | No setting; it's listed as `/cards`   |
| Contributions elsewhere, the first time              | No setting; it's listed as `/sources` |
| A group whose only active repo is private            | `groups`                              |

- **Raising the default level counts too.** `private.anonymousShow` sets the level of every row without its own.
- **A group can start waiting by itself,** when its public repos go quiet. It's listed with no figures until you approve
  it, and approving it needs [a key you add once](../template/README.md#add-a-key-for-groups-with-one-private-repo).
  [Private work](private-work.md#groups-with-one-active-private-repo) lists the few cases that don't wait.
- **On a first setup, everything here waits,** your sources included, so the first run publishes no activity.

The exact rule is in the header of `packages/core/src/publish/widening.ts`.

## What doesn't wait

Everything else publishes on the next run. Some of it shows less:

- a lower `show` level, or a row or name taken away. Once a run has published that, going back up waits again.
  Removing a row also means [retiring its number](private-work.md#row-numbers-are-never-reused).

**Some of it can show more, so check it before you merge:**

- **Public repos by name,** each with its owner, from turning `countReposYouDontOwn` on or listing them in a group's
  `repos`.
- **A group's label.** It's free text, so it can hold a client's name or an email you haven't listed.
- **A new group,** or a source or repo added to one, unless its only active repo is private.
- **Languages** you stop hiding, and excluded paths you take off.
- **A repo that changed visibility on GitHub.** The next run says so
  ([what that tells a reader](private-work.md#when-a-repo-goes-public-or-private)).

## How to approve

**From the Actions tab:**

1. Read `tallied.yml` on your default branch. Approving covers everything in it at that moment.
2. Open **Actions** → **Tallied** → **Run workflow**.
3. Tick **Approve waiting changes**, and run it.

The job summary of each daily run lists what's waiting, by its place in the file, such as `/named/repos/0`.

**From your dashboard,** signed in: the Overview lists what's waiting, and **Approve and run** starts the same run for
you. It starts nothing if `tallied.yml` changed after the list was made, but the run still approves the file as it is
when it starts.

Approve and run needs your sign-in App to have Actions write. That also lets anyone holding a stolen sign-in token start
an approving run ([The sign-in Worker](../README.md#the-sign-in-worker) says what else). Without it, approve from the
Actions tab.

## Which runs approve

Only a **new run** that **you**, the repo's owner, start **by hand** on the **default branch** with the box ticked.

| This run                  | Approves? | Why                                                                  |
| ------------------------- | --------- | -------------------------------------------------------------------- |
| A scheduled run           | No        | Nobody started it                                                    |
| A run someone else starts | No        | Only the owner approves                                              |
| A run on another branch   | No        | Its `tallied.yml` may not be the one you merged                      |
| A re-run, of any kind     | No        | It keeps the first attempt's `tallied.yml`, which may be out of date |

Re-runs also publish less than you might expect:

- **Re-running only the failed jobs** never publishes an earlier attempt's files. If `read` passed before, nothing is
  published.
- **Re-running a whole scheduled run** after its time has passed publishes nothing.

Start a new run instead.

## If it didn't work

| What you see                                       | Why                                                                     | Do this                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- |
| Your approving run shows as cancelled              | GitHub keeps only one run waiting, and the next hourly wake replaced it | Start it again once the other run has finished |
| A change is held back again just after approving   | Your site can take a few minutes to serve the new file                  | Approve again                                  |
| A group still waits after you approved             | The run has no usable `TALLIED_FINGERPRINT_KEY`                         | [Add the key][key], then approve again         |
| A run stops, saying it can't read the last publish | GitHub is down, the site isn't HTTPS, or the file is damaged or older   | Fix that if you can, or start an approving run |
| A run stops over a row's number                    | A published number was reused or dropped                                | See [Row numbers are never reused][numbers]    |

[key]: ../template/README.md#add-a-key-for-groups-with-one-private-repo
[numbers]: private-work.md#row-numbers-are-never-reused

## After an update

When an update changes the data file's version, the older file can't be read, so the next run needs your approval:

1. Set `schemaVersion` in `tallied.yml` to the new version, in the same change as the new pin. An old one is refused.
2. Check each anonymous row's `show`. An update can make a level publish more
   ([which versions did](private-work.md#what-each-version-added)).
3. Read that version's "Update" in the [changelog](../CHANGELOG.md). It says if the file gained something no setting
   controls.
4. Approve one new run.

## How approval is remembered

Tallied keeps no separate list. Each run reads what you approved from the settings in your published `tallied.json`.

- **That file can only hold things back.** A run publishes what both it and `tallied.yml` allow, so nothing appears that
  `tallied.yml` doesn't list.
- **If it can't be read,** a run without approval stops and your last cards stay as they were. A new approving run
  publishes again.
- **It's only as safe as your default branch and Pages site.** Anyone who can change either could approve for you:
  [Keeping it safe](../template/README.md#keeping-it-safe) says how to protect both.

## Names the leak test still stops

Some changes publish without your approval, but every run still stops if one would show:

- **a private repo you haven't named,** by its full owner/name;
- **its short name,** unless that is exactly (ignoring case) a word the run publishes anyway, such as a shown repo's
  name or a language. A group label never counts as such a word;
- **that repo's owner,** unless a published repo shows it, you name it in `named.owners`, or it's your own account;
- **a source's owner** you haven't named, other than your own account; or
- **an address** in `TALLIED_EMAILS`.

It knows only the private repos the run collects. Any other owner shows in the name of each of its public repos that's
published. [The leak test](private-work.md#the-leak-test) says how it looks.
