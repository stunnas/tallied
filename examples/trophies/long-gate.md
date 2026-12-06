# Long Gate

<img src="long-gate.svg" alt="Long Gate, a trophy on the Activity card: Days in a row with activity; levels 7 · 14 · 30 · 60 · 100. Drawn at level 5 of 5." dir="auto">

**How it's earned:** Days in a row with activity.

It's one of the Activity card's trophies, and reads the past year.

| Level | At least |
| --- | --- |
| 1 | 7 |
| 2 | 14 |
| 3 | 30 |
| 4 | 60 |
| 5 | 100 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [long-gate]
```

[All trophies](README.md)
