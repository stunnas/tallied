# Private work

**In short:** your private work counts in full in your totals. A private repo's name stays out unless you choose to
show it, with [one narrow exception](#what-strangers-see), and every run checks its own files for names before it
publishes.

- [What strangers see](#what-strangers-see)
- [Choose what a repo shows](#choose-what-a-repo-shows)
- [Row numbers are never reused](#row-numbers-are-never-reused)
- [Groups with one active private repo](#groups-with-one-active-private-repo)
- [When a repo goes public or private](#when-a-repo-goes-public-or-private)
- [Which repos are counted](#which-repos-are-counted)
- [Contributions elsewhere](#contributions-elsewhere)
- [The leak test](#the-leak-test)
- [Every figure, in detail](#every-figure-in-detail)
- [What each version added](#what-each-version-added)

## What strangers see

| Repo                                                | How it appears                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| Public                                              | By name                                                          |
| Public, but its owner is a source you haven't named | Counted like a private one, since its name would show the owner  |
| Private, listed in `named.repos`                    | By name                                                          |
| Private, listed in `private.anonymousRows`          | As "Private project N"                                           |
| Any other private repo                              | No row of its own. It counts in your totals and its groups' rows |

The owner of your Tallied repo doesn't need naming: its public repos appear by name. A group's row can be one private
repo's figures, so such a group waits for your approval, with
[a few exceptions](#groups-with-one-active-private-repo).

**What Tallied never publishes** is a name or identifier you haven't chosen to show. There is one exception: a private
repo's short name that is exactly (ignoring case) a word the run publishes anyway, such as a shown repo's name. A group
label never counts as such a word, but it's your own text, so [the leak test can miss a name in it](#the-leak-test).

Three more things to know:

- **How many private repos were counted** is published only with `private.showCount`.
- **How long your PRs wait for someone else's first review** is published only with `firstReviewTimes`, and never in a
  private repo's own row. A group whose only active repo is private shows that repo's, once
  it's published.
- **Languages** are named from GitHub Linguist's list, and anything else is published as Other. So a file extension
  named after a project or client never shows as a language. A language Linguist puts in a group counts as that group,
  as in GitHub's own statistics: TSX as TypeScript, JSON with Comments as JSON. The list is
  in `packages/core/src/languages/`, where `extract-linguist.ts` says how to update it.

## Choose what a repo shows

Give a private repo a numbered row by listing its node ID, and pick a `show` level:

```yaml
private:
  anonymousRows: [{ id: R_kgDOAAAAAA, number: 1, show: counts }]
```

Each level shows everything in the ones above it:

| `show`       | The row holds                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| `counts`     | Daily commits, PRs, reviews, issues and releases; when and what kind of work it was; how PRs and reviews went |
| `lines`      | Also lines, imported lines, lines in test files, and commits and PRs by size                                  |
| `everything` | Also languages by name. The default, unless `private.anonymousShow` sets another                              |

- **A language can identify a project.** Use `lines` or `counts` for a repo with a rare one.
- **A row publishes the repo's whole history**, not only what comes after.
- **The level limits only that row.** Your totals count everything at every level.
- **Showing more waits for your approval** ([Approving changes](approving-changes.md)).
- **Showing less doesn't wait.** It publishes on the next run, and after that run, going back up waits again.
- **Trading a name for a numbered row waits too**, because the row is new.
- **To take away its name or row,** take it out of `named.repos`, or remove its row and
  [retire its number](#row-numbers-are-never-reused). It still counts in your totals and its groups' rows; to leave it
  out of those too, see [Which repos are counted](#which-repos-are-counted).
- **Files already published stay** in the `tallied` branch's history when you show less.

[Every figure, in detail](#every-figure-in-detail) lists what each level holds.

## Row numbers are never reused

Once a publish has shown "Private project 1", that number stays with that repo: it's written in the
row's own entry. Otherwise a later repo's figures could
be read as the first one's in the `tallied` branch's older files.

**When you remove a row,** add its number to `private.retiredNumbers` in the same change:

```yaml
private:
  anonymousRows: []
  retiredNumbers: [1]
```

A run compares `tallied.yml` with the last publish, and stops, approved or not, when:

- a number that publish showed is now another repo's;
- a number is gone from both the rows and the list; or
- a retired number was taken off the list.

No row may take a retired number. The dashboard's Settings, signed in, removes a row and retires its number in one step.

**Check the list yourself before approving a run that can't read the last publish:** it has nothing to compare with.
That happens on the first run after an update that changes the version, or while your site can't be reached.

## Groups with one active private repo

A group whose only active repo is private would show that repo's figures and languages under the group's label. So it
**waits for your approval**, listed with no figures.

It doesn't wait when:

- that repo is your only active repo of all, since your totals are already its row; or
- `firstReviewTimes` is off, and the repo is named or already has a row at `everything`. With it on, the group still
  waits, because a group's row has first-review times and a private repo's own row never does.

**It can start waiting by itself.** Activity decides it, so a group starts waiting when its public repos go quiet.

**What holding a group doesn't hide:**

- Figures that other published rows give by subtraction, such as a group of two repos less one's own row.
- A group with an active public repo isn't held. On a day its public repos are quiet, its row is its private repo's day.

**What approving one records.** The file's settings hold the group's label and a fingerprint: a keyed hash of the label
and the repo's ID that only your runs can make, with the secret `TALLIED_FINGERPRINT_KEY`. No one can work out which
repo it is, though a changed fingerprint shows that the group's repo changed. Without the secret, such a group always
waits.

**What waiting tells a reader.** The file names the group in `heldGroups`, so a dashboard can say it waits; Tallied's
Overview does, and Approve and run lists it. A reader learns that the group has private activity and nothing else
active, which its missing rows already hint at. It can change from run to run.

## When a repo goes public or private

The next run notes the change in the file's `visibility`:

| Change            | What it says                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| Private to public | A repo that was "Private project N", and is now shown by name, is listed with its number and its name |
| Public to private | The repo is only counted, never named there                                                           |

- **A repo made public is linked to its old row.** The `tallied` branch's older files already allow that link; this
  spells it out in the current file, and it stays in that history. A repo that had no numbered row isn't listed.
- **A repo made private is still noticed.** The count tells a reader it went private rather than being deleted. If you
  name it in `named.repos`, it's shown by name anyway.
- **An old ID can point to a new row.** Each public repo's entry carries its node ID, which isn't secret, and which
  stays in the branch's history. If the repo later goes private and you give it a numbered row, `tallied.yml` lists the
  same ID, so anyone can see which "Private project N" it became. Its daily figures, published back through its whole
  history, would show that anyway.

Runs match repos by ID, so a deployed file can't make the count answer for a guessed name. The rules are in the header
of `packages/core/src/publish/visibility.ts`.

## Which repos are counted

- **A source counts every repo its owner owns**, except forks.
- **To leave a private repo out,** leave it out of the repos you pick for that owner's App install or fine-grained
  token. It's then out of the repos, rows and totals. It can still count, unnamed, in
  [contributions elsewhere](#contributions-elsewhere).
- **A public repo can't be left out yet**, since every token can read all public repos.
- **Repos no source owns** count only with `countReposYouDontOwn` (on by default), or when a group lists them in its
  `repos`.

The rules are in the header of `packages/source-github/src/collect.ts`.

## Contributions elsewhere

Work in private repos no source can read, such as another organization's, can still count. The file's `elsewhere` holds
one number for each UTC day of the past year, with no type, repo or owner.

**It's published only when all of these hold:**

1. You've approved it once. Turning it on waits for an approving run, like the Public and private card.
2. Your GitHub profile shows private contributions (its "Include private contributions on my profile" setting).
3. No repo your sources read is private. If one is, the run leaves the figure out and says so in the job summary.

**Why the third rule:** asked with a fine-grained token, GitHub's count holds every private contribution, whatever the
token can read. In a check, an App installation's count was much smaller, seemingly leaving out the private repos it
reads. Either way, it's certain to be work no source reads only when no repo the sources read is private.

**What to expect from it:** the figure is GitHub's own and may differ from Tallied's counts, and it follows whole UTC
days rather than your time zone. When your sources read public repos only, private repos you left out of an install or
token count here, unnamed.

The rules are in `packages/source-github/src/api/elsewhere.ts`.

## The leak test

Before a run publishes, a separate check reads every file it would publish and **writes nothing if it finds a
problem**.

| It looks for                          | How                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Names, IDs, owners and emails         | A text scan, also in escaped and encoded forms, and as names a card cut short with "…" (`leak-text.ts`) |
| Anything the data file shouldn't hold | A check of the file's shape (`leak-shape.ts`)                                                           |

It doesn't trust the code that decided what to publish: that rule is in `packages/core/src/publish/exposure.ts`,
applied by `publish()` (`publish.ts`), and `leakTest()` (`leak-test.ts`) checks the result apart from it.

**The names it stops:**

- a private repo you haven't named, by its full owner/name;
- its short name as a separate word, unless that is exactly (ignoring case) a word the run publishes anyway, such as a
  shown repo's name or a language. A group label never counts as such a word;
- that repo's owner, unless a published repo shows it, you name it in `named.owners`, or it's your own account;
- a source's owner you haven't named, other than your own account; and
- an address in `TALLIED_EMAILS`.

**What it can't stop:**

- A private repo's name inside a longer word, such as `my-secret-app`, or written another way, such as with spaces, in a
  group's label.
- A private repo the run doesn't collect, since it doesn't know its name.
- An owner not listed above, which shows in the name of each of its public repos that's published.

**The files it skips** are the dashboard's own. They hold no data and are the same for everyone, so they're
published only as exact copies of the Action's build (`packages/action/src/dashboard.ts`).

## Every figure, in detail

**Your totals,** overall and per group, count commits, PRs, reviews, issues, lines and languages. Imported lines, from
commits over 5,000 lines, are counted apart.

**Each daily row** holds:

| Figure         | What's published                                                                                         | A private row holds it from |
| -------------- | -------------------------------------------------------------------------------------------------------- | --------------------------- |
| Commits        | A count, by hour, by type (`feat`, `fix` and so on, or none) and by subject length in characters         | `counts`                    |
| Sessions       | Runs of commits with no gap over two hours, their total minutes, and how many fall in each length bin    | `counts`                    |
| PRs and issues | Counts, PRs closed without merging, and hours to merge                                                   | `counts`                    |
| Your reviews   | By outcome, their comments, and how many hours after a PR's author marked it ready you first reviewed it | `counts`                    |
| First reviews  | How long your PRs wait for someone else's, only with `firstReviewTimes`                                  | never                       |
| Releases       | How many you published in repos your sources own                                                         | `counts`                    |
| Lines          | Added and removed, imported lines, and those in test files                                               | `lines`                     |
| Sizes          | Commits by size in lines, and PRs by size                                                                | `lines`                     |
| Languages      | By name                                                                                                  | `everything`                |

- **Commit messages** are read only for their type and their subject's length. A merge's type is always none, and it has
  no subject length.
- **Sessions** are worked out across all the repos a row covers.
- **No single PR or review is recorded.** But on a day with one PR or review, a row's bins describe that one. On a quiet
  day, your review times show roughly when its author marked it ready.

**A repo's own entry** holds its stars, forks and creation day when it's public or named, and its node ID when it's
public. An unnamed private repo's never appear, even in a total.

**The file** also holds your follower count, as it was when the file was made, and whether `tallied.yml` sets `timezone`
or leaves the UTC default (`timezoneSet`), so a reader can tell a chosen time zone from the default.

The rules are in the headers of `commits/commit-style.ts`, `prs/pr-flow.ts` and `languages/test-paths.ts`, in
`packages/core/src/`.

## What each version added

An update can make a level you already approved publish more, so **check each row's `show` before approving the first
run after updating**. These are values of `schemaVersion` in `tallied.yml`:

| From     | What's new                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| `0.5.0`  | `everything` publishes languages by name. Before, it published the same as `lines`                               |
| `0.6.0`  | Hours, types, sizes and sessions                                                                                 |
| `0.7.0`  | PRs closed, PR and review times, review outcomes and comments, and PRs by size                                   |
| `0.8.0`  | Releases and lines in test files, and a named private repo's stars, forks and creation day                       |
| `0.9.0`  | Subject lengths and session lengths                                                                              |
| `0.10.0` | `visibility`. The first run after updating to it lists nothing, as it can't read the older file                  |
| `0.11.0` | `private.retiredNumbers`                                                                                         |
| `0.12.0` | A group whose only active repo is private waits for approval, and `settings.privateGroups` records approved ones |
| `0.13.0` | `heldGroups`                                                                                                     |
