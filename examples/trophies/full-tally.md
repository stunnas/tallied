# Full Tally

<img src="full-tally.svg" alt="Full Tally, a trophy on the Activity card: Weeks with activity; levels 10 · 20 · 30 · 40 · every week. Drawn at level 5 of 5." dir="auto">

**How it's earned:** Weeks with activity.

It's one of the Activity card's trophies, and reads the past year.

| Level | At least |
| --- | --- |
| 1 | 10 |
| 2 | 20 |
| 3 | 30 |
| 4 | 40 |
| 5 | Every week the year touches (52 or 53) |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [full-tally]
```

[All trophies](README.md)
