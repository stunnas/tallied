# Well Reviewed

<img src="well-reviewed.svg" alt="Well Reviewed trophy tile, drawn at its top level" dir="auto">

**How it's earned:** A median wait under a day for others' first review of your pull requests.

It's one of the Pull requests card's trophies, and reads the past year.

It needs 10 first reviews or more before it can be earned.

It has one level: earned or not.

It counts only with `firstReviewTimes: true` in `tallied.yml`, since it reads how long others took to first review your pull requests.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to 3, in order):

```yaml
cards:
  trophies: [well-reviewed]
```

[All trophies](README.md)
