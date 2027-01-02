# Changelog

What each release of the Tallied Action changes, newest first, under "Added", "Fixed" and, when a site has to do
something to move to it, "Update". Each fix or feature PR adds its own entry, under the version it will ship as, except the setup command's (scope
`create-tallied`), which isn't released with the Action; the README's "Releasing" says which version that is, and
how a release is made. The sections up to v0.6.0 were written
from the commits' subjects afterwards, so they carry no "Update" notes; the template's README says what sites set up
before v0.4.0 had to change. The versions up to v0.6.0 were also numbered by hand, and some features shipped as patch
releases (v0.4.1, and v0.5.1 to v0.5.4) rather than raising the middle number; every release after v0.6.0 is numbered
by `bun run release` from its commits.

## v0.23.0

### Added

- Settings' **Cards** section: the layout, the preset (a swatch for each of the twelve), the mode, how the cards draw
  languages (their colors, marks and logos) and colors of your own for any language, and the profile card's trophies
  on a shelf of every trophy's badge, earned ones lit with their level, with the card's three places above it to fill,
  swap and clear. Beside it, on a draft, the profile card drawn by the Card studio's renderer in the draft's look;
  signed out, the card as published, beside what `cards/look.json` publishes. Nothing in it waits for approval

## v0.22.0

### Added

- Settings' **Groups** section: the groups as a list beside the selected group's panel. Signed in, a group's label,
  sources, repos (a public repo by owner/name, added once GitHub says it's public; a private repo by its ID) and its own Count repos you
  don't own can change; renaming a group takes the extra cards that count it along, and Remove group asks first and
  says how many of them go too. A group renamed after its approval with one private repo, or one whose one repo, given
  by its ID, is new to it, is marked as waiting for approval. Signed out, it shows each group's label and the commits the
  last publish counted for it, never a repo's ID
- The Overview names the groups the last run held for approval (`heldGroups`), and Approve and run lists them as
  waiting

## v0.21.0

### Added

- Settings' **Languages** section: Languages before Other, the smallest share named, and which languages the cards and
  the dashboard name. Signed in, it lists the last publish's languages over the past year, each with a checkbox, its
  share and where the cards put it; untick one to hide it (`languages.hide`), and Stop hiding takes off a hidden
  language the year doesn't have. A preview names what the Languages card would show, and it says the cards have room
  for 4 before Other. Hiding a language is marked Shows less and showing one again Shows more; none of it waits for
  approval, as `tallied.json` keeps every language. Signed out, it shows what `cards/look.json` publishes

## v0.20.0

### Added

- `tallied.json` names the groups a run held for approval, because each one's only active repo is private, in a new
  `heldGroups` list, present only when the run held one, for a dashboard to say which groups wait (Tallied's own
  doesn't show it yet). It tells a reader
  that such a group has private activity and nothing else active, which its missing rows already hinted at. The leak
  test stops a file whose `heldGroups` names a group its own copy of the rule doesn't hold

### Update

- In the same change as the new pin, set `schemaVersion` in `tallied.yml` to `0.13.0`: the data file gains a field,
  so the first run after the update can't read the last publish and waits for you. Then start one run of the workflow
  by hand with "Approve waiting changes" ticked; later runs publish as before

## v0.19.0

### Added

- A group whose only active repo is private waits for approval, as its row would be that repo's figures and languages
  under the group's label. Activity decides it, so the run checks it every run: a group can start waiting when its
  public repos go quiet. Your only active repo of all doesn't count, nor, while `firstReviewTimes` is off, does a named
  repo or an anonymous row already shown at `everything`. Until approved, the group is listed with no figures. The data file's settings record an approved
  group by its label and a fingerprint (`settings.privateGroups`), a keyed hash of the label and the repo's ID that
  only your runs can make with the new `TALLIED_FINGERPRINT_KEY` secret, never the ID; another private repo becoming
  the group's only active one waits again. The leak test, with its own copy of the rule, stops a run whose file shows
  such a group's figures unless that run approves it or the last publish recorded it with the same fingerprint
- `languages.hide` in `tallied.yml`: languages the cards and the dashboard don't name. The next language takes a hidden
  one's place, and its lines still count in every total and in Other; `tallied.json` keeps every language, and
  `cards/look.json` lists the hidden ones. Hiding waits for no approval

### Update

- Set the secret `TALLIED_FINGERPRINT_KEY` in the `tallied-sources` environment (the template README's "Approving
  changes" has the command), and add `TALLIED_FINGERPRINT_KEY: ${{ secrets.TALLIED_FINGERPRINT_KEY }}` to the `env`
  of the workflow's "Read, publish and run the leak test" step, as the template's has it. Without it, a group whose
  only active repo is private waits even on a run you approve; nothing else needs it
- In the same change as the new pin, set `schemaVersion` in `tallied.yml` to `0.12.0`: the config, the data file and
  the look file gain fields, so the first run after the update can't read the last publish and waits for you. Then
  start one run of the workflow by hand with "Approve waiting changes" ticked; later runs publish as before. A group
  whose only active repo is private, which published before, is listed with no figures until that run approves it

## v0.18.0

### Added

- Settings' **Names and reviews** section edits Owners shown by name (`named.owners`), Private repos shown by name
  (`named.repos`) and Publish first-review times (`firstReviewTimes`). Signed in, **Add owner** asks GitHub whether
  the login has an account once typing pauses, and waits for that answer: it refuses a login GitHub finds no account
  for, one already listed, and your own. **Add repo** takes a private repo's ID and refuses an anonymous row's. A new owner or named repo, or first-review times
  turned on, waits for approval; taking one off shows less. Named repos are listed by ID signed in, with the names the
  last publish showed below them, and by those names only signed out
- What strangers see counts the owners and named repos a draft adds or takes off, and lists first-review times

## v0.17.0

### Added

- Settings' **Privacy** section edits the anonymous rows (`private.anonymousRows`): each "Private project N" with what
  the last publish showed for it, its own level or Default, and, signed in, its node ID. **Add row** takes a private
  repo's ID and gives it the next number no row, retired number or publish has used; **Remove** retires a published
  row's number in `private.retiredNumbers` and keeps the row struck through, with Restore, until you save. Beside the
  field, a `gh repo list` command with your login lists your private repos' IDs. A new row waits for approval, and a
  removed one shows less. Signed out, the rows show by number only, never an ID
- Settings and Approve and run check anonymous row numbers against the last publish, as the run does: a `tallied.yml`
  that reuses or drops a published number is a problem Save waits on, and Approve and run says the run would refuse it
- Settings' text fields, the excluded paths' included, have an edge that stands 3:1 against the card, as WCAG asks of
  a control

## v0.16.0

### Added

- `private.retiredNumbers` in `tallied.yml`: the numbers of removed anonymous rows, which no row may use again, so a
  later repo's figures are never read as an earlier "Private project N"'s. The data file's settings carry the list,
  and when the run can read the last publish, it stops, approved or not, when `tallied.yml` gives a published number
  to another repo, drops a published row without retiring its number, or takes a number off the list

### Update

- Set `schemaVersion` in `tallied.yml` to `0.11.0` in the same change as the new pin: the config and the data file
  gain a field, so the version changes and the first run after the update can't read the last publish and waits for
  you. Start one run of the workflow by hand with "Approve waiting changes" ticked; later runs publish as before. That
  run can't read the last publish, so it doesn't check anonymous row numbers: if you removed a row by hand since it
  was published, add its number to `private.retiredNumbers` first

## v0.15.1

### Fixed

- The dashboard no longer shows a card or trophy tile cached from an earlier run beside the data file's newer figures:
  it asks for each by the time the data file was made. Its scripts, style sheets and icon are asked for by a version
  from their build, so a file a browser kept from one release, for the ten minutes Pages allows, is never reused for
  another's

## v0.15.0

### Added

- Settings' **Privacy** section: **Publish how many private repos** (`private.showCount`) and **Private projects show**
  (`private.anonymousShow`), with Private repos shown as always counted in totals. Turning the count on, or raising the
  rows' level past what's approved, is marked Waits for approval, and Review and save marks it on its own row, with
  each Private project the rows' level moves listed under it with its own mark

## v0.14.0

### Added

- Settings marks each change in the draft as **Waits for approval**, **Shows more, no approval** or **Shows less**,
  on its control, in Review and save and in the pull request's text, with **Where it shows** beside the mark: what the
  change does in the data file, the cards and the dashboard. A new last section, **What strangers see**, lists what
  each of them publishes now and after you save, and says when a repo changed visibility since the last publish,
  signed out too
- Settings' **Review and save** is two tabs, the changes in words with their marks and the lines of `tallied.yml`, with
  Back to editing and Save as pull request beside Discard, so where Settings fits the window nothing needs the page to
  scroll. Review and save and Save as pull request are filled as the main action, as Copy snippet is

## v0.13.0

### Added

- The data file lists the repos whose visibility changed on GitHub since the last publish, in `visibility`: a
  "Private project N" that's now public and shown by name, by its number and name, and how many repos the last
  publish showed as public that are now private, never by name. Each public repo's entry now carries its node ID, which
  the next run matches by. The README's "Private work" says what that tells a reader. The dashboard shows it in a coming release ([#146](https://github.com/stunnas/tallied/pull/146))

### Update

- Set `schemaVersion` in `tallied.yml` to `0.10.0` in the same change as the new pin: the new field publishes
  something no setting gates, so the version changes and the first run after the update waits for you. Start one run
  of the workflow by hand with "Approve waiting changes" ticked; later runs publish as before.

## v0.12.0

### Added

- **Settings** fits the window on a wide screen that's tall enough: the heading, its buttons and the section list stay
  put, and only the open section scrolls, ending where its settings end. A signed-in draft now lasts through a reload
  of the tab, kept in the tab's session storage with the edits before it, and **Undo** steps back through them one at
  a time; Save ends what Undo can step back through, and Discard, signing out or a new sign-in drops the kept draft.
  A new tab starts from GitHub's file as before; a duplicated tab copies the draft, as it copies the sign-in ([#144](https://github.com/stunnas/tallied/pull/144))

## v0.11.2

### Fixed

- **Help**'s section lists and its link to the next topic are at least 24px tall on a wide screen, the smallest
  target WCAG 2.2 AA asks for (2.5.8); they were 22px and 18px. The dashboard's browser tests now scan every page with
  axe, and check a focus outline at every stop Tab reaches, the height of the page's controls and of the items in the
  Background and Theme menus and Schedule's list pickers, 200% zoom and reduced motion ([#142](https://github.com/stunnas/tallied/pull/142))

## v0.11.1

### Fixed

- **Help** reads better to a screen reader: the status strip's facts are read with a pause between them, the search
  box and each code example's file are named once, and the day chart's legend and the cost meter's caption aren't
  read again after their labels; the chart's label now reads "The first wake after 06:00, the default hour, publishes"
  ([#136](https://github.com/stunnas/tallied/pull/136))

## v0.11.0

### Added

- **Help** is a reference in seven topics tied to your page: a status strip with when it last published, and, signed
  in, when it next does and what waits for your approval; badges in its contents; "On your page" lines in its
  answers; search with highlighted matches; an "I want to" filter and "Only my setup". Where the screen is roomy and
  tall enough, the contents, the topic and its outline each scroll on their own, and picking a section glides to it.
  Help is its own script, `help.js`, loaded when it opens ([#132](https://github.com/stunnas/tallied/pull/132))

## v0.10.0

### Added

- Settings' **Review and save** says what changes in words before the lines, such as "Publishes from 06:00 →
  22:00", and shows the lines in one column or side by side (on a wide screen), only the changes or the whole file,
  with only the words that changed marked within a changed line
  ([#129](https://github.com/stunnas/tallied/pull/129))

### Fixed

- Settings shows **Discard** only once there's something to discard
  ([#129](https://github.com/stunnas/tallied/pull/129))
- Help's steps for waking once a day name each line of the workflow to change, keepalive's condition included
  ([#129](https://github.com/stunnas/tallied/pull/129))

## v0.9.0

### Added

- `schedule.hour` in `tallied.yml`: the hour, in your time zone, your stats publish from each day (06:00 by default),
  and `command: due`, which tells a workflow that wakes every hour whether this wake should publish: when that hour came
  in the last three hours and the site hasn't published since, so a wake GitHub starts late or skips is caught up, and
  a run that keeps failing is tried a few times a day, not every hour. Settings' Schedule section changes the hour
  ([#127](https://github.com/stunnas/tallied/pull/127))
- A Help page in the dashboard (the ? in the header, beside the Background and Theme menus): when the site updates,
  what the hourly wakes cost, three ways to change the time, and why an update might not come
  ([#127](https://github.com/stunnas/tallied/pull/127))

### Update

- Nothing changes until you move your workflow: one from before v0.9.0 still runs once a day at its own time, whatever
  `schedule.hour` says. To publish at your hour, copy the template's `.github/workflows/tallied.yml` once it's pinned to
  v0.9.0 (the template pin that follows this release): it wakes every hour, and its first job, `due`, runs
  `command: due` and skips the rest when it isn't time. On a private repo that's about 700 Actions minutes a month;
  the README's "When it publishes" says how to keep a daily workflow instead.

## v0.8.1

### Fixed

- Settings' **Save as pull request** names its branch `tallied-settings-…` instead of `tallied/settings-…`, which GitHub
  refused (422) beside the run's `tallied` branch, so saving never made its branch
  ([#123](https://github.com/stunnas/tallied/pull/123))

## v0.8.0

### Added

- `command: freshness`, for a freshness alarm workflow: it fails when your site's `tallied.json` was published more than
  36 hours ago, so GitHub emails whoever last changed the alarm's schedule when the daily run stops quietly. The
  template's `.github/workflows/freshness.yml` runs it daily
  ([#111](https://github.com/stunnas/tallied/pull/111))

## v0.7.0

### Added

- Approve and run on the dashboard's Overview: once signed in, it lists the changes waiting for your approval and
  starts the approving run, then says how it ended ([#107](https://github.com/stunnas/tallied/pull/107))

### Update

- To use Approve and run, give your sign-in App **Actions: Read and write** (its settings on GitHub → Permissions),
  then accept the new permission on its installation. That also lets a stolen sign-in token start an approving run,
  turn the workflow off, and re-run, cancel or delete runs: the README's "The sign-in Worker" says what that means.
  Without it, the Overview still lists what's waiting, and you approve from the Actions tab as before.

## v0.6.1

### Fixed

- Stop a run whose group label is exactly an unnamed private repo's short name, which the leak test let through
  ([#100](https://github.com/stunnas/tallied/pull/100))

### Update

- If a run now stops with "Leak test: private-repo-name", the likely cause is a group's label in `tallied.yml` that is
  the name of one of your private repos you haven't named: rename the group, or name the repo in `named.repos` if you
  mean to show it. With no groups set, the default group's label is All, so a private repo named `all` stops the run:
  add a group with another label.

## v0.6.0

### Added

- Save Settings' draft as a pull request, after showing what changed ([#95](https://github.com/stunnas/tallied/pull/95))
- Take a token only from a sign-in the dashboard's tab started ([#94](https://github.com/stunnas/tallied/pull/94))
- Sign in to Settings and read tallied.yml from GitHub into the draft ([#93](https://github.com/stunnas/tallied/pull/93))
- Publish the sign-in Worker's address beside the dashboard ([#91](https://github.com/stunnas/tallied/pull/91))
- Add the sign-in Worker that gives the repo's owner a GitHub token ([#90](https://github.com/stunnas/tallied/pull/90))
- Add a read-only Settings page, and the draft model sign-in will edit with ([#89](https://github.com/stunnas/tallied/pull/89))

### Fixed

- Retry an answer that isn't JSON, as GitHub sends during outages ([#92](https://github.com/stunnas/tallied/pull/92))

## v0.5.4

### Added

- Start on the CRT warp background, rather than the glow ([#86](https://github.com/stunnas/tallied/pull/86))

## v0.5.3

### Added

- Finish the Card studio as designed, with a Background and a Theme menu ([#82](https://github.com/stunnas/tallied/pull/82))
- Add the Card studio, drawing your cards in the browser in any look ([#81](https://github.com/stunnas/tallied/pull/81))
- Draw the new mark: three tally strokes and a t, with a coral strike and full stop ([#83](https://github.com/stunnas/tallied/pull/83))

## v0.5.2

### Added

- Publish the card settings a run drew with, for the dashboard's Card studio ([#79](https://github.com/stunnas/tallied/pull/79))

## v0.5.1

### Added

- Open the dashboard from the site's own address ([#77](https://github.com/stunnas/tallied/pull/77))

## v0.5.0

### Added

- Publish a read-only Overview at /dashboard/, styled with Tailwind over the tokens ([#75](https://github.com/stunnas/tallied/pull/75))
- Show every trophy in the examples, with how it's earned, its levels and its tile ([#72](https://github.com/stunnas/tallied/pull/72))
- Add an examples gallery: every card in each layout, every preset in light and dark ([#70](https://github.com/stunnas/tallied/pull/70))

### Fixed

- Draw every trophy tile with the same three lines at one compact height ([#73](https://github.com/stunnas/tallied/pull/73))

## v0.4.1

### Added

- Read your account through your run App, and pin the Action to v0.4.0 ([#66](https://github.com/stunnas/tallied/pull/66))

### Fixed

- Count a language in its Linguist group, as GitHub does, so TSX counts as TypeScript ([#67](https://github.com/stunnas/tallied/pull/67))

## v0.4.0

### Added

- Count commits GitHub attributes to you, so TALLIED_EMAILS is optional ([#63](https://github.com/stunnas/tallied/pull/63))
- Draw contributions elsewhere on the Activity and profile cards ([#62](https://github.com/stunnas/tallied/pull/62))
- Publish contributions elsewhere, daily counts of work in private repos no source reads ([#61](https://github.com/stunnas/tallied/pull/61))
- Collect each source with the run App's read-only installation token ([#60](https://github.com/stunnas/tallied/pull/60))
- Hold the Split card's first publish until the owner approves it ([#59](https://github.com/stunnas/tallied/pull/59))
- Draw every card in the run, publish it beside tallied.json with a README snippet ([#58](https://github.com/stunnas/tallied/pull/58))
- Draw the Split card, public against private, from the data file's own rows ([#57](https://github.com/stunnas/tallied/pull/57))
- Draw any card for one group or one repo, set under cards.scoped in tallied.yml ([#55](https://github.com/stunnas/tallied/pull/55))
- Draw the Commit style and Projects cards in all three layouts ([#52](https://github.com/stunnas/tallied/pull/52))
- Draw the Rhythm and Pull requests cards in all three layouts ([#51](https://github.com/stunnas/tallied/pull/51))
- Black-or-white logos on preset colors, a recolor option, and picked colors ([#50](https://github.com/stunnas/tallied/pull/50))
- Color each language from GitHub or its logo, and mark it by logo or square ([#49](https://github.com/stunnas/tallied/pull/49))
- Draw the Languages and Activity cards in all three layouts ([#48](https://github.com/stunnas/tallied/pull/48))
- Draw the profile card in the Instrument and Ledger layouts, set in tallied.yml ([#47](https://github.com/stunnas/tallied/pull/47))
- Show each language's logo in the profile card, as its owner allows ([#46](https://github.com/stunnas/tallied/pull/46))
- Draw the profile card in the Signal layout, with its trophy row ([#45](https://github.com/stunnas/tallied/pull/45))
- Earn the 37 trophies from the data file, each withheld while a setting it reads is off ([#44](https://github.com/stunnas/tallied/pull/44))
- Publish subject and session lengths, and whether the time zone is set ([#43](https://github.com/stunnas/tallied/pull/43))
- Keep card text in order across scripts, and test that it fits ([#41](https://github.com/stunnas/tallied/pull/41))
- Download pinned fonts for other scripts only when a card needs them ([#40](https://github.com/stunnas/tallied/pull/40))
- Render cards from TSX with their fonts, colors and the card check ([#39](https://github.com/stunnas/tallied/pull/39))
- Measure and fit card text with HarfBuzz's shaper ([#37](https://github.com/stunnas/tallied/pull/37))
- Embed card fonts as pinned subsets ([#36](https://github.com/stunnas/tallied/pull/36))
- Map each preset's faces to the type roles ([#35](https://github.com/stunnas/tallied/pull/35))

### Fixed

- Publish contributions elsewhere only when no source reads a private repo ([#64](https://github.com/stunnas/tallied/pull/64))
- Skip merges in the profile card's commit total, as the Committed trophy does ([#54](https://github.com/stunnas/tallied/pull/54))
- Skip merges in the commit-style metric, so its trophies match the Commit style card ([#53](https://github.com/stunnas/tallied/pull/53))

## v0.3.0

### Added

- Add the reach, project life, test share and release metrics ([#32](https://github.com/stunnas/tallied/pull/32))
- Publish releases, test lines, repo reach and followers ([#31](https://github.com/stunnas/tallied/pull/31))
- Add the PR flow and review depth metrics ([#30](https://github.com/stunnas/tallied/pull/30))
- Publish PR flow and review figures, with first-review times opt-in ([#29](https://github.com/stunnas/tallied/pull/29))
- Add streak, calendar, time-pattern, session and commit-style metrics ([#28](https://github.com/stunnas/tallied/pull/28))
- Publish commits by hour, type and size, and sessions ([#27](https://github.com/stunnas/tallied/pull/27))
- Publish per-repo languages and imported lines, and add the first metrics ([#26](https://github.com/stunnas/tallied/pull/26))

## v0.2.0

### Added

- Collect from the approved sources on every read ([#24](https://github.com/stunnas/tallied/pull/24))
- Collect the sources into grouped repos and daily rows ([#23](https://github.com/stunnas/tallied/pull/23))
- Read a source's owner, repos, PRs, reviews and issues from the API ([#22](https://github.com/stunnas/tallied/pull/22))
- Count the user's commits and lines per day from git ([#21](https://github.com/stunnas/tallied/pull/21))
- Tell a file's language and whether it counts from its path ([#20](https://github.com/stunnas/tallied/pull/20))
- Keep source tokens in a default-branch environment ([#18](https://github.com/stunnas/tallied/pull/18))

## v0.1.0

### Added

- Hold back changes that show more until the owner approves them ([#11](https://github.com/stunnas/tallied/pull/11))
- Add action.yml and the template workflow ([#10](https://github.com/stunnas/tallied/pull/10))
- Count private work in full and check only names and IDs ([#8](https://github.com/stunnas/tallied/pull/8))
- Add the escaping module, the card check and the injection test ([#7](https://github.com/stunnas/tallied/pull/7))
- Add the private-detail filter and the leak test ([#6](https://github.com/stunnas/tallied/pull/6))
- Add the config and data-file schemas ([#4](https://github.com/stunnas/tallied/pull/4))

### Fixed

- Approve nothing on a re-run ([#12](https://github.com/stunnas/tallied/pull/12))
