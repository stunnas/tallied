# Examples

Every Tallied card in each layout, the profile card in all 12 presets in light and dark, the
Languages card's color and logo options, and every trophy. Each card is shown wide (830 px), then narrow
(410 px); trophy tiles are narrow only. The figures
are made up, so they show no one's real activity: one invented year, the same on every card. Commit totals skip
merge commits, while the charts of commits by hour and weekday include them, as on real cards.

The `tallied.yml` lines above each example give its look; the Tallied README's
["Make it yours"](../README.md#make-it-yours) explains each setting.

These files are generated: run `bun run examples` from the repo root after changing how cards look. A test
fails when they're out of date.

- [Signal layout](#signal-layout)
- [Instrument layout](#instrument-layout)
- [Ledger layout](#ledger-layout)
- [Presets in light and dark](#presets-in-light-and-dark)
- [Language colors and marks](#language-colors-and-marks)
- [Trophies](trophies/README.md): every trophy, how it's earned and its levels, each on its own page

## Signal layout

One big number up front. All 8 cards, with the Signal preset.

```yaml
cards:
  layout: signal
  preset: signal
```

### Profile

<img src="layouts/signal/profile.svg" alt="Profile card, Signal layout and preset, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="layouts/signal/profile-narrow.svg" alt="Profile card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Languages

<img src="layouts/signal/languages.svg" alt="Languages card, Signal layout and preset, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="layouts/signal/languages-narrow.svg" alt="Languages card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Activity

<img src="layouts/signal/activity.svg" alt="Activity card, Signal layout and preset, wide (830 px). Activity, past year: current streak 23 days, longest 41 days; 217 active days, in 51 of 53 weeks. This week so far: 2 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York." dir="auto">

<img src="layouts/signal/activity-narrow.svg" alt="Activity card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Rhythm

<img src="layouts/signal/rhythm.svg" alt="Rhythm card, Signal layout and preset, wide (830 px). Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 20, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 10, 8 am 39, 9 am 79, 10 am 98, 11 am 89, 12 pm 59, 1 pm 79, 2 pm 98, 3 pm 89, 4 pm 69, 5 pm 59, 6 pm 59, 7 pm 89, 8 pm 118, 9 pm 138, 10 pm 89, 11 pm 39. By weekday: Monday 234, Tuesday 305, Wednesday 269, Thursday 258, Friday 176, Saturday 47, Sunday 41. Times in America/New_York." dir="auto">

<img src="layouts/signal/rhythm-narrow.svg" alt="Rhythm card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Pull requests

<img src="layouts/signal/pull-requests.svg" alt="Pull requests card, Signal layout and preset, wide (830 px). Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/signal/pull-requests-narrow.svg" alt="Pull requests card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Commit style

<img src="layouts/signal/commit-style.svg" alt="Commit style card, Signal layout and preset, wide (830 px). Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%." dir="auto">

<img src="layouts/signal/commit-style-narrow.svg" alt="Commit style card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Projects

<img src="layouts/signal/projects.svg" alt="Projects card, Signal layout and preset, wide (830 px). Projects, past year: 9 public and named repos with activity: 7 active and 2 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/signal/projects-narrow.svg" alt="Projects card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

### Public and private

<img src="layouts/signal/split.svg" alt="Public and private card, Signal layout and preset, wide (830 px). Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 98,400 public, 84,800 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 9, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 9, 8 am 19, 9 am 47, 10 am 57, 11 am 57, 12 pm 38, 1 pm 47, 2 pm 57, 3 pm 47, 4 pm 38, 5 pm 28, 6 pm 38, 7 pm 66, 8 pm 85, 9 pm 94, 10 pm 56, 11 pm 28. Private commits by hour, busiest 9 pm: 12 am 11, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 20, 9 am 32, 10 am 41, 11 am 32, 12 pm 21, 1 pm 32, 2 pm 41, 3 pm 42, 4 pm 31, 5 pm 31, 6 pm 21, 7 pm 23, 8 pm 33, 9 pm 44, 10 pm 33, 11 pm 11. Hours in America/New_York; sessions aren&apos;t split. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/signal/split-narrow.svg" alt="Public and private card, Signal layout and preset, narrow (410 px), with the same figures." dir="auto">

## Instrument layout

The figures as a grid. All 8 cards, with the Instrument preset.

```yaml
cards:
  layout: instrument
  preset: instrument
```

### Profile

<img src="layouts/instrument/profile.svg" alt="Profile card, Instrument layout and preset, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="layouts/instrument/profile-narrow.svg" alt="Profile card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Languages

<img src="layouts/instrument/languages.svg" alt="Languages card, Instrument layout and preset, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="layouts/instrument/languages-narrow.svg" alt="Languages card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Activity

<img src="layouts/instrument/activity.svg" alt="Activity card, Instrument layout and preset, wide (830 px). Activity, past year: current streak 23 days, longest 41 days; 217 active days, in 51 of 53 weeks. This week so far: 2 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York." dir="auto">

<img src="layouts/instrument/activity-narrow.svg" alt="Activity card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Rhythm

<img src="layouts/instrument/rhythm.svg" alt="Rhythm card, Instrument layout and preset, wide (830 px). Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 20, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 10, 8 am 39, 9 am 79, 10 am 98, 11 am 89, 12 pm 59, 1 pm 79, 2 pm 98, 3 pm 89, 4 pm 69, 5 pm 59, 6 pm 59, 7 pm 89, 8 pm 118, 9 pm 138, 10 pm 89, 11 pm 39. By weekday: Monday 234, Tuesday 305, Wednesday 269, Thursday 258, Friday 176, Saturday 47, Sunday 41. Times in America/New_York." dir="auto">

<img src="layouts/instrument/rhythm-narrow.svg" alt="Rhythm card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Pull requests

<img src="layouts/instrument/pull-requests.svg" alt="Pull requests card, Instrument layout and preset, wide (830 px). Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/instrument/pull-requests-narrow.svg" alt="Pull requests card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Commit style

<img src="layouts/instrument/commit-style.svg" alt="Commit style card, Instrument layout and preset, wide (830 px). Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%." dir="auto">

<img src="layouts/instrument/commit-style-narrow.svg" alt="Commit style card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Projects

<img src="layouts/instrument/projects.svg" alt="Projects card, Instrument layout and preset, wide (830 px). Projects, past year: 9 public and named repos with activity: 7 active and 2 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/instrument/projects-narrow.svg" alt="Projects card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

### Public and private

<img src="layouts/instrument/split.svg" alt="Public and private card, Instrument layout and preset, wide (830 px). Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 98,400 public, 84,800 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 9, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 9, 8 am 19, 9 am 47, 10 am 57, 11 am 57, 12 pm 38, 1 pm 47, 2 pm 57, 3 pm 47, 4 pm 38, 5 pm 28, 6 pm 38, 7 pm 66, 8 pm 85, 9 pm 94, 10 pm 56, 11 pm 28. Private commits by hour, busiest 9 pm: 12 am 11, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 20, 9 am 32, 10 am 41, 11 am 32, 12 pm 21, 1 pm 32, 2 pm 41, 3 pm 42, 4 pm 31, 5 pm 31, 6 pm 21, 7 pm 23, 8 pm 33, 9 pm 44, 10 pm 33, 11 pm 11. Hours in America/New_York; sessions aren&apos;t split. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/instrument/split-narrow.svg" alt="Public and private card, Instrument layout and preset, narrow (410 px), with the same figures." dir="auto">

## Ledger layout

Ruled rows of labels and figures. All 8 cards, with the Ledger preset.

```yaml
cards:
  layout: ledger
  preset: ledger
```

### Profile

<img src="layouts/ledger/profile.svg" alt="Profile card, Ledger layout and preset, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="layouts/ledger/profile-narrow.svg" alt="Profile card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Languages

<img src="layouts/ledger/languages.svg" alt="Languages card, Ledger layout and preset, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="layouts/ledger/languages-narrow.svg" alt="Languages card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Activity

<img src="layouts/ledger/activity.svg" alt="Activity card, Ledger layout and preset, wide (830 px). Activity, past year: current streak 23 days, longest 41 days; 217 active days, in 51 of 53 weeks. This week so far: 2 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York." dir="auto">

<img src="layouts/ledger/activity-narrow.svg" alt="Activity card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Rhythm

<img src="layouts/ledger/rhythm.svg" alt="Rhythm card, Ledger layout and preset, wide (830 px). Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 20, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 10, 8 am 39, 9 am 79, 10 am 98, 11 am 89, 12 pm 59, 1 pm 79, 2 pm 98, 3 pm 89, 4 pm 69, 5 pm 59, 6 pm 59, 7 pm 89, 8 pm 118, 9 pm 138, 10 pm 89, 11 pm 39. By weekday: Monday 234, Tuesday 305, Wednesday 269, Thursday 258, Friday 176, Saturday 47, Sunday 41. Times in America/New_York." dir="auto">

<img src="layouts/ledger/rhythm-narrow.svg" alt="Rhythm card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Pull requests

<img src="layouts/ledger/pull-requests.svg" alt="Pull requests card, Ledger layout and preset, wide (830 px). Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/ledger/pull-requests-narrow.svg" alt="Pull requests card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Commit style

<img src="layouts/ledger/commit-style.svg" alt="Commit style card, Ledger layout and preset, wide (830 px). Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%." dir="auto">

<img src="layouts/ledger/commit-style-narrow.svg" alt="Commit style card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Projects

<img src="layouts/ledger/projects.svg" alt="Projects card, Ledger layout and preset, wide (830 px). Projects, past year: 9 public and named repos with activity: 7 active and 2 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/ledger/projects-narrow.svg" alt="Projects card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

### Public and private

<img src="layouts/ledger/split.svg" alt="Public and private card, Ledger layout and preset, wide (830 px). Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 98,400 public, 84,800 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 9, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 9, 8 am 19, 9 am 47, 10 am 57, 11 am 57, 12 pm 38, 1 pm 47, 2 pm 57, 3 pm 47, 4 pm 38, 5 pm 28, 6 pm 38, 7 pm 66, 8 pm 85, 9 pm 94, 10 pm 56, 11 pm 28. Private commits by hour, busiest 9 pm: 12 am 11, 1 am 10, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 20, 9 am 32, 10 am 41, 11 am 32, 12 pm 21, 1 pm 32, 2 pm 41, 3 pm 42, 4 pm 31, 5 pm 31, 6 pm 21, 7 pm 23, 8 pm 33, 9 pm 44, 10 pm 33, 11 pm 11. Hours in America/New_York; sessions aren&apos;t split. Across 12 repos, 3 private, counted, not named." dir="auto">

<img src="layouts/ledger/split-narrow.svg" alt="Public and private card, Ledger layout and preset, narrow (410 px), with the same figures." dir="auto">

## Presets in light and dark

The profile card in each of the 12 presets, in light and in dark. Any preset works with any layout, so the layouts take turns here. Left to its default, `mode: auto`, a card follows the reader's light or dark setting, as every other example on this page does.

### Signal, light

```yaml
cards:
  layout: signal
  preset: signal
  mode: light
```

<img src="presets/signal-light.svg" alt="Profile card, Signal preset, Signal layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/signal-light-narrow.svg" alt="Profile card, Signal preset, Signal layout, light, narrow (410 px), with the same figures." dir="auto">

### Signal, dark

```yaml
cards:
  layout: signal
  preset: signal
  mode: dark
```

<img src="presets/signal-dark.svg" alt="Profile card, Signal preset, Signal layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/signal-dark-narrow.svg" alt="Profile card, Signal preset, Signal layout, dark, narrow (410 px), with the same figures." dir="auto">

### Instrument, light

```yaml
cards:
  layout: instrument
  preset: instrument
  mode: light
```

<img src="presets/instrument-light.svg" alt="Profile card, Instrument preset, Instrument layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/instrument-light-narrow.svg" alt="Profile card, Instrument preset, Instrument layout, light, narrow (410 px), with the same figures." dir="auto">

### Instrument, dark

```yaml
cards:
  layout: instrument
  preset: instrument
  mode: dark
```

<img src="presets/instrument-dark.svg" alt="Profile card, Instrument preset, Instrument layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/instrument-dark-narrow.svg" alt="Profile card, Instrument preset, Instrument layout, dark, narrow (410 px), with the same figures." dir="auto">

### Ledger, light

```yaml
cards:
  layout: ledger
  preset: ledger
  mode: light
```

<img src="presets/ledger-light.svg" alt="Profile card, Ledger preset, Ledger layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/ledger-light-narrow.svg" alt="Profile card, Ledger preset, Ledger layout, light, narrow (410 px), with the same figures." dir="auto">

### Ledger, dark

```yaml
cards:
  layout: ledger
  preset: ledger
  mode: dark
```

<img src="presets/ledger-dark.svg" alt="Profile card, Ledger preset, Ledger layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/ledger-dark-narrow.svg" alt="Profile card, Ledger preset, Ledger layout, dark, narrow (410 px), with the same figures." dir="auto">

### Monochrome, light

```yaml
cards:
  layout: signal
  preset: monochrome
  mode: light
```

<img src="presets/monochrome-light.svg" alt="Profile card, Monochrome preset, Signal layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/monochrome-light-narrow.svg" alt="Profile card, Monochrome preset, Signal layout, light, narrow (410 px), with the same figures." dir="auto">

### Monochrome, dark

```yaml
cards:
  layout: signal
  preset: monochrome
  mode: dark
```

<img src="presets/monochrome-dark.svg" alt="Profile card, Monochrome preset, Signal layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/monochrome-dark-narrow.svg" alt="Profile card, Monochrome preset, Signal layout, dark, narrow (410 px), with the same figures." dir="auto">

### High Contrast, light

```yaml
cards:
  layout: instrument
  preset: high-contrast
  mode: light
```

<img src="presets/high-contrast-light.svg" alt="Profile card, High Contrast preset, Instrument layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/high-contrast-light-narrow.svg" alt="Profile card, High Contrast preset, Instrument layout, light, narrow (410 px), with the same figures." dir="auto">

### High Contrast, dark

```yaml
cards:
  layout: instrument
  preset: high-contrast
  mode: dark
```

<img src="presets/high-contrast-dark.svg" alt="Profile card, High Contrast preset, Instrument layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/high-contrast-dark-narrow.svg" alt="Profile card, High Contrast preset, Instrument layout, dark, narrow (410 px), with the same figures." dir="auto">

### Matrix, light

```yaml
cards:
  layout: ledger
  preset: matrix
  mode: light
```

<img src="presets/matrix-light.svg" alt="Profile card, Matrix preset, Ledger layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/matrix-light-narrow.svg" alt="Profile card, Matrix preset, Ledger layout, light, narrow (410 px), with the same figures." dir="auto">

### Matrix, dark

```yaml
cards:
  layout: ledger
  preset: matrix
  mode: dark
```

<img src="presets/matrix-dark.svg" alt="Profile card, Matrix preset, Ledger layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/matrix-dark-narrow.svg" alt="Profile card, Matrix preset, Ledger layout, dark, narrow (410 px), with the same figures." dir="auto">

### Synthwave, light

```yaml
cards:
  layout: signal
  preset: synthwave
  mode: light
```

<img src="presets/synthwave-light.svg" alt="Profile card, Synthwave preset, Signal layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/synthwave-light-narrow.svg" alt="Profile card, Synthwave preset, Signal layout, light, narrow (410 px), with the same figures." dir="auto">

### Synthwave, dark

```yaml
cards:
  layout: signal
  preset: synthwave
  mode: dark
```

<img src="presets/synthwave-dark.svg" alt="Profile card, Synthwave preset, Signal layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/synthwave-dark-narrow.svg" alt="Profile card, Synthwave preset, Signal layout, dark, narrow (410 px), with the same figures." dir="auto">

### Sunrise, light

```yaml
cards:
  layout: instrument
  preset: sunrise
  mode: light
```

<img src="presets/sunrise-light.svg" alt="Profile card, Sunrise preset, Instrument layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/sunrise-light-narrow.svg" alt="Profile card, Sunrise preset, Instrument layout, light, narrow (410 px), with the same figures." dir="auto">

### Sunrise, dark

```yaml
cards:
  layout: instrument
  preset: sunrise
  mode: dark
```

<img src="presets/sunrise-dark.svg" alt="Profile card, Sunrise preset, Instrument layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/sunrise-dark-narrow.svg" alt="Profile card, Sunrise preset, Instrument layout, dark, narrow (410 px), with the same figures." dir="auto">

### Deep Sea, light

```yaml
cards:
  layout: ledger
  preset: deep-sea
  mode: light
```

<img src="presets/deep-sea-light.svg" alt="Profile card, Deep Sea preset, Ledger layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/deep-sea-light-narrow.svg" alt="Profile card, Deep Sea preset, Ledger layout, light, narrow (410 px), with the same figures." dir="auto">

### Deep Sea, dark

```yaml
cards:
  layout: ledger
  preset: deep-sea
  mode: dark
```

<img src="presets/deep-sea-dark.svg" alt="Profile card, Deep Sea preset, Ledger layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/deep-sea-dark-narrow.svg" alt="Profile card, Deep Sea preset, Ledger layout, dark, narrow (410 px), with the same figures." dir="auto">

### Forest, light

```yaml
cards:
  layout: signal
  preset: forest
  mode: light
```

<img src="presets/forest-light.svg" alt="Profile card, Forest preset, Signal layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/forest-light-narrow.svg" alt="Profile card, Forest preset, Signal layout, light, narrow (410 px), with the same figures." dir="auto">

### Forest, dark

```yaml
cards:
  layout: signal
  preset: forest
  mode: dark
```

<img src="presets/forest-dark.svg" alt="Profile card, Forest preset, Signal layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/forest-dark-narrow.svg" alt="Profile card, Forest preset, Signal layout, dark, narrow (410 px), with the same figures." dir="auto">

### Bubblegum, light

```yaml
cards:
  layout: instrument
  preset: bubblegum
  mode: light
```

<img src="presets/bubblegum-light.svg" alt="Profile card, Bubblegum preset, Instrument layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/bubblegum-light-narrow.svg" alt="Profile card, Bubblegum preset, Instrument layout, light, narrow (410 px), with the same figures." dir="auto">

### Bubblegum, dark

```yaml
cards:
  layout: instrument
  preset: bubblegum
  mode: dark
```

<img src="presets/bubblegum-dark.svg" alt="Profile card, Bubblegum preset, Instrument layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/bubblegum-dark-narrow.svg" alt="Profile card, Bubblegum preset, Instrument layout, dark, narrow (410 px), with the same figures." dir="auto">

### Ember, light

```yaml
cards:
  layout: ledger
  preset: ember
  mode: light
```

<img src="presets/ember-light.svg" alt="Profile card, Ember preset, Ledger layout, light, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/ember-light-narrow.svg" alt="Profile card, Ember preset, Ledger layout, light, narrow (410 px), with the same figures." dir="auto">

### Ember, dark

```yaml
cards:
  layout: ledger
  preset: ember
  mode: dark
```

<img src="presets/ember-dark.svg" alt="Profile card, Ember preset, Ledger layout, dark, wide (830 px). @example, past year: 1,284 commits (merge commits skipped), 88 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named)." dir="auto">

<img src="presets/ember-dark-narrow.svg" alt="Profile card, Ember preset, Ledger layout, dark, narrow (410 px), with the same figures." dir="auto">

## Language colors and marks

The Languages card in the Signal preset, one option at a time. Each language in its own color with its logo is the default for every preset except Monochrome and High Contrast, which take the preset's colors.

### Own colors and logos

```yaml
cards:
  layout: signal
  preset: signal
  languageColors: language
  languageMarks: logo
```

<img src="languages/logos.svg" alt="Languages card, Signal preset, own colors and logos, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="languages/logos-narrow.svg" alt="Languages card, Signal preset, own colors and logos, narrow (410 px), with the same figures." dir="auto">

### Colored squares

Without a logo, a language whose color came from its logo takes GitHub's color for it, or a chart color where that's too close to another language's.

```yaml
cards:
  layout: signal
  preset: signal
  languageMarks: square
```

<img src="languages/squares.svg" alt="Languages card, Signal preset, colored squares instead of logos, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="languages/squares-narrow.svg" alt="Languages card, Signal preset, colored squares instead of logos, narrow (410 px), with the same figures." dir="auto">

### The preset's colors

```yaml
cards:
  layout: signal
  preset: signal
  languageColors: preset
```

<img src="languages/preset-colors.svg" alt="Languages card, Signal preset, the preset&apos;s chart colors, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="languages/preset-colors-narrow.svg" alt="Languages card, Signal preset, the preset&apos;s chart colors, narrow (410 px), with the same figures." dir="auto">

### Every logo tinted

```yaml
cards:
  layout: signal
  preset: signal
  languageLogos: recolor
```

<img src="languages/recolored-logos.svg" alt="Languages card, Signal preset, every logo tinted in its language&apos;s color, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="languages/recolored-logos-narrow.svg" alt="Languages card, Signal preset, every logo tinted in its language&apos;s color, narrow (410 px), with the same figures." dir="auto">
