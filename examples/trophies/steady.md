# Steady

<img src="steady.svg" alt="Steady trophy tile, drawn at its top level" dir="auto">

**How it's earned:** Days with activity in the year.

It's one of the Activity card's trophies, and reads the past year.

Its five levels, each reached at the amount in its row:

| Level | At least |
| --- | --- |
| 1 | 25 |
| 2 | 50 |
| 3 | 100 |
| 4 | 150 |
| 5 | 200 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to 3, in order):

```yaml
cards:
  trophies: [steady]
```

[All trophies](README.md)
