# Night Owl

<img src="night-owl.svg" alt="Night Owl, a trophy on the Rhythm card: Commits from midnight to 5 am; levels 5 · 10 · 25 · 50 · 100. Drawn at level 5 of 5." dir="auto">

**How it's earned:** Commits from midnight to 5 am.

It's one of the Rhythm card's trophies, and reads the past year.

| Level | At least |
| --- | --- |
| 1 | 5 |
| 2 | 10 |
| 3 | 25 |
| 4 | 50 |
| 5 | 100 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [night-owl]
```

[All trophies](README.md)
