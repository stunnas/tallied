# Steady

<img src="steady.svg" alt="Steady, a trophy on the Activity card: Days with activity in the year; levels 25 · 50 · 100 · 150 · 200. Drawn at level 5 of 5." dir="auto">

**How it's earned:** Days with activity in the year.

It's one of the Activity card's trophies, and reads the past year.

| Level | At least |
| --- | --- |
| 1 | 25 |
| 2 | 50 |
| 3 | 100 |
| 4 | 150 |
| 5 | 200 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [steady]
```

[All trophies](README.md)
