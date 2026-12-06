# Weekends Off

<img src="weekends-off.svg" alt="Weekends Off trophy tile, drawn at its top level" dir="auto">

**How it's earned:** Whole weekends off after a week with activity.

It's one of the Activity card's trophies, and reads the past year.

Its five levels, each reached at the amount in its row:

| Level | At least |
| --- | --- |
| 1 | 5 |
| 2 | 10 |
| 3 | 20 |
| 4 | 30 |
| 5 | 40 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to 3, in order):

```yaml
cards:
  trophies: [weekends-off]
```

[All trophies](README.md)
