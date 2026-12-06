# Every Month

<img src="every-month.svg" alt="Every Month, a trophy on the Activity card: Activity in each of the last twelve whole months; one level. Earned." dir="auto">

**How it's earned:** Activity in each of the last twelve whole months.

It's one of the Activity card's trophies, and reads the twelve whole months before the current one.

It has one level: earned or not.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [every-month]
```

[All trophies](README.md)
