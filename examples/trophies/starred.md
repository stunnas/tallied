# Starred

<img src="starred.svg" alt="Starred trophy tile, drawn at its top level" dir="auto">

**How it's earned:** Stars on your most-starred public or named repo.

It's one of the Projects card's trophies, and reads the stars on your public and named repos as they are when the data file is made.

Its five levels, each reached at the amount in its row:

| Level | At least |
| --- | --- |
| 1 | 5 |
| 2 | 10 |
| 3 | 25 |
| 4 | 50 |
| 5 | 100 |

Each level is a stroke in its tally; the fifth strikes through the four before it.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to 3, in order):

```yaml
cards:
  trophies: [starred]
```

[All trophies](README.md)
