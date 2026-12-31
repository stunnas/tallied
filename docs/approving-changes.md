# Approving changes

**In short:** some changes to `tallied.yml` that show more, such as naming a private repo or adding a source, wait until
you approve them. Until then, daily runs keep publishing what you approved last. Others publish on the next run, so check
[what doesn't wait](#what-doesnt-wait) before you merge.

- [What waits](#what-waits)
- [What doesn't wait](#what-doesnt-wait)
- [How to approve](#how-to-approve)
- [Which runs approve](#which-runs-approve)
- [If it didn't work](#if-it-didnt-work)
- [After an update](#after-an-update)
- [How approval is remembered](#how-approval-is-remembered)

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
  it, and renaming one you approved makes it wait again. Approving it needs [a key you add once](../template/README.md#add-a-key-for-groups-with-one-private-repo).
  [Private work](private-work.md#groups-with-one-active-private-repo) lists the few cases that don't wait.
- **On a first setup, everything here waits,** your sources included, so the first run publishes no activity.

The exact rule is in the header of `packages/core/src/publish/widening.ts`.

## What doesn't wait

Everything else publishes on the next run.

**Showing less doesn't wait:** a lower `show` level, or a name or row taken away. Once a run has published that, going
back up waits again. Two things to know:

- Trading a name for a numbered row waits, because the row is new.
- Removing a row also means [retiring its number](private-work.md#row-numbers-are-never-reused).

**Some changes show more and still don't wait, so check these before you make them:**

- **Public repos by name,** each with its owner, from turning `countReposYouDontOwn` on or listing them in a group's
  `repos`.
- **A group's label.** It's free text, so it can hold a client's name or an email you haven't listed.
- **A new group,** or a source or repo added to one, private repos included, unless its only active repo is private.
- **Languages on your cards and dashboard:** ones you stop hiding, or more of them named (`languages.top`,
  `languages.minShare`). `tallied.json` always holds every language.
- **Excluded paths** you take off.
- **An existing source pointed at another account,** by changing its token step's `owner`, its owner secret, or the token
  stored under the same secret name. Add a new source instead, so it waits
  ([Keeping it safe](../template/README.md#keeping-it-safe)).

**A repo that changes visibility on GitHub** doesn't wait either. When a "Private project N" repo goes public, the next
run lists its number beside its name. Repos that went private are counted, not named
([what that tells a reader](private-work.md#when-a-repo-goes-public-or-private)).

Every run, approved or not, still stops if it would publish
[a name the leak test knows](private-work.md#the-leak-test).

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

| What you see                                       | Why                                                                     | Do this                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Your approving run shows as cancelled              | GitHub keeps only one run waiting, and the next hourly wake replaced it | Start a new run (not Re-run), with the box ticked, once the other has finished        |
| A change is held back again just after approving   | Your site can take a few minutes to serve the new file                  | Approve again, with a new run                                                         |
| A group still waits after you approved             | The run has no usable `TALLIED_FINGERPRINT_KEY`                         | [Add the key][key], check your workflow passes it, then approve again                 |
| A run stops, saying it can't read the last publish | GitHub is down, the site isn't HTTPS, or the file is damaged or older   | Fix that if you can. Or [check the row numbers][numbers], then start an approving run |
| A run stops over a row's number                    | A published number was reused or dropped                                | See [Row numbers are never reused][numbers]                                           |

[key]: ../template/README.md#add-a-key-for-groups-with-one-private-repo
[numbers]: private-work.md#row-numbers-are-never-reused

## After an update

When an update changes the data file's version, the older file can't be read, so the next run needs your approval:

1. Set `schemaVersion` in `tallied.yml` to the new version, in the same change as the new pin. An old one is refused.
2. Check each anonymous row's `show`. An update can make a level publish more
   ([which versions did](private-work.md#what-each-version-added)).
3. Read that version's "Update" in the [changelog](../CHANGELOG.md). It says if the file gained something no setting
   controls.
4. Check that `private.retiredNumbers` lists every number you've retired. This run
   [can't compare it with the last publish](private-work.md#row-numbers-are-never-reused).
5. Approve one new run.

## How approval is remembered

Tallied keeps no separate list. Each run reads what you approved from the settings in your published `tallied.json`.

- **It never adds to your settings.** For the changes that wait, a run without approval publishes only what both that file
  and `tallied.yml` allow.
- **If it can't be read,** a run without approval stops and your last cards stay as they were. A new approving run
  publishes again.
- **It's only as safe as your default branch and Pages site.** Anyone who can change either could approve what's
  waiting: [Keeping it safe](../template/README.md#keeping-it-safe) says how to protect both.
