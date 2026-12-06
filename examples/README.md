# Examples

Every Tallied card in each layout, preset and option, each at both widths: wide (830 px) above narrow (410 px).
The figures are made up, so they show no one's real activity. Each section shows the `tallied.yml` settings for
its look; the Tallied README's ["Make it yours"](../README.md#make-it-yours) explains each one.

These files are generated: run `bun run examples` from the repo root after changing how cards look. A test
fails when they're out of date.

- [Signal layout](#signal-layout)
- [Instrument layout](#instrument-layout)
- [Ledger layout](#ledger-layout)
- [Presets](#presets)
- [Light and dark](#light-and-dark)
- [Language colors and marks](#language-colors-and-marks)

## Signal layout

One big number up front. All eight cards, with the Signal preset.

```yaml
cards:
  layout: signal
  preset: signal
```

### Profile

<img src="layouts/signal/profile.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="layouts/signal/profile-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Languages

<img src="layouts/signal/languages.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="layouts/signal/languages-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

### Activity

<img src="layouts/signal/activity.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

<img src="layouts/signal/activity-narrow.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

### Rhythm

<img src="layouts/signal/rhythm.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

<img src="layouts/signal/rhythm-narrow.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

### Pull requests

<img src="layouts/signal/pull-requests.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

<img src="layouts/signal/pull-requests-narrow.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

### Commit style

<img src="layouts/signal/commit-style.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

<img src="layouts/signal/commit-style-narrow.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

### Projects

<img src="layouts/signal/projects.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/signal/projects-narrow.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

### Public and private

<img src="layouts/signal/split.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/signal/split-narrow.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

## Instrument layout

The figures as a grid. All eight cards, with the Instrument preset.

```yaml
cards:
  layout: instrument
  preset: instrument
```

### Profile

<img src="layouts/instrument/profile.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="layouts/instrument/profile-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Languages

<img src="layouts/instrument/languages.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="layouts/instrument/languages-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

### Activity

<img src="layouts/instrument/activity.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

<img src="layouts/instrument/activity-narrow.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

### Rhythm

<img src="layouts/instrument/rhythm.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

<img src="layouts/instrument/rhythm-narrow.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

### Pull requests

<img src="layouts/instrument/pull-requests.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

<img src="layouts/instrument/pull-requests-narrow.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

### Commit style

<img src="layouts/instrument/commit-style.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

<img src="layouts/instrument/commit-style-narrow.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

### Projects

<img src="layouts/instrument/projects.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/instrument/projects-narrow.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

### Public and private

<img src="layouts/instrument/split.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/instrument/split-narrow.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

## Ledger layout

Ruled rows of labels and figures. All eight cards, with the Ledger preset.

```yaml
cards:
  layout: ledger
  preset: ledger
```

### Profile

<img src="layouts/ledger/profile.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="layouts/ledger/profile-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Languages

<img src="layouts/ledger/languages.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="layouts/ledger/languages-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

### Activity

<img src="layouts/ledger/activity.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

<img src="layouts/ledger/activity-narrow.svg" alt="Activity, past year: current streak 23 days, longest 41 days; 232 active days, in 51 of 53 weeks. This week so far: 3 active days. Each week is drawn as a tally of its active days, a week with none as a dot. Days count in America/New_York.">

### Rhythm

<img src="layouts/ledger/rhythm.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

<img src="layouts/ledger/rhythm-narrow.svg" alt="Rhythm, past year: busiest hour 9 pm, busiest day Tuesday; 312 sessions, 1 hour 40 minutes on average; a gap over 2 hours ends a session. Commits by hour: 12 am 2, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 4, 9 am 8, 10 am 10, 11 am 9, 12 pm 6, 1 pm 8, 2 pm 10, 3 pm 9, 4 pm 7, 5 pm 6, 6 pm 6, 7 pm 9, 8 pm 12, 9 pm 14, 10 pm 9, 11 pm 4. By weekday: Monday 40, Tuesday 52, Wednesday 46, Thursday 44, Friday 30, Saturday 8, Sunday 7. Times in America/New_York.">

### Pull requests

<img src="layouts/ledger/pull-requests.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

<img src="layouts/ledger/pull-requests-narrow.svg" alt="Pull requests, past year: 88 merged of 96 opened, 5 closed without merging; median time to merge under 24 hours. 141 reviews given, 2.4 comments per review, median review response under 1 hour. Across 9 repos, 3 private, counted, not named.">

### Commit style

<img src="layouts/ledger/commit-style.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

<img src="layouts/ledger/commit-style-narrow.svg" alt="Commit style, past year: 1,284 commits, merges skipped; a typical commit changes under 50 lines. Types: Feat 34%, Fix 27%, Refactor 14%, CI 11%, Other 14%. Conventional messages: 84%; median subject length under 50 characters; small commits, under 50 lines: 61%.">

### Projects

<img src="layouts/ledger/projects.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/ledger/projects-narrow.svg" alt="Projects, past year: 12 public and named repos with activity: 9 active and 3 quiet, with no activity in the last 180 days. 1,210 stars, 214 followers, 14 releases; test share, by lines changed, 31%. Top public repos: example/tally-marks, 934 stars, 6 releases; example/ferrule, 264 stars, 1 release; example/dotfiles, 12 stars, no releases. Across 12 repos, 3 private, counted, not named.">

### Public and private

<img src="layouts/ledger/split.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

<img src="layouts/ledger/split-narrow.svg" alt="Public and private, past year: 62% of commits in public repos, 796 public and 488 private. Lines changed: 64,100 public, 52,300 private. PRs merged: 71 public, 17 private. Reviews given: 98 public, 43 private. Top language: TypeScript public, Go private. Public commits by hour, busiest 9 pm: 12 am 1, 1 am 0, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 1, 8 am 2, 9 am 5, 10 am 6, 11 am 6, 12 pm 4, 1 pm 5, 2 pm 6, 3 pm 5, 4 pm 4, 5 pm 3, 6 pm 4, 7 pm 7, 8 pm 9, 9 pm 10, 10 pm 6, 11 pm 3. Private commits by hour, busiest 10 am: 12 am 1, 1 am 1, 2 am 0, 3 am 0, 4 am 0, 5 am 0, 6 am 0, 7 am 0, 8 am 2, 9 am 3, 10 am 5, 11 am 3, 12 pm 2, 1 pm 3, 2 pm 4, 3 pm 4, 4 pm 3, 5 pm 3, 6 pm 2, 7 pm 2, 8 pm 3, 9 pm 4, 10 pm 3, 11 pm 1. Hours in America/New_York; sessions aren't split. Across 12 repos, 3 private, counted, not named.">

## Presets

The profile card in each of the twelve presets, in the Signal layout. Any preset works with any layout.

```yaml
cards:
  preset: synthwave
```

### Signal

<img src="presets/signal.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/signal-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Instrument

<img src="presets/instrument.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/instrument-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Ledger

<img src="presets/ledger.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/ledger-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Monochrome

<img src="presets/monochrome.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/monochrome-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### High Contrast

<img src="presets/high-contrast.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/high-contrast-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Matrix

<img src="presets/matrix.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/matrix-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Synthwave

<img src="presets/synthwave.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/synthwave-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Sunrise

<img src="presets/sunrise.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/sunrise-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Deep Sea

<img src="presets/deep-sea.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/deep-sea-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Forest

<img src="presets/forest.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/forest-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Bubblegum

<img src="presets/bubblegum.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/bubblegum-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Ember

<img src="presets/ember.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="presets/ember-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

## Light and dark

By default a card follows the reader's light or dark setting (`auto`, as every other example here does). Set `mode` to keep one.

```yaml
cards:
  mode: light
```

### Light

<img src="modes/light.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="modes/light-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

### Dark

<img src="modes/dark.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

<img src="modes/dark-narrow.svg" alt="@example, past year: 1,284 commits (merge commits skipped), 96 PRs merged, 141 reviews, 23-day streak. Languages: TypeScript 46%, Rust 21%, Go 12%, Python™ 9%, Other 12%. Trophies: Night Owl, Every Day of the Week, Full Tally. 12 repos, 3 of them private (counted, not named).">

## Language colors and marks

The Languages card with each language in its own color and logo (the default), with colored squares instead of logos, and with the preset's own chart colors.

```yaml
cards:
  languageMarks: square
  languageColors: preset
```

### Own colors and logos

<img src="languages/logos.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="languages/logos-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

### Squares (`languageMarks: square`)

<img src="languages/squares.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="languages/squares-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

### Preset colors (`languageColors: preset`)

<img src="languages/preset-colors.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">

<img src="languages/preset-colors-narrow.svg" alt="Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped.">
