# Comeback

<img src="comeback.svg" alt="Comeback, a trophy on the Activity card: Active again after 30 or more days with none; one level. Earned." dir="auto">

**How it's earned:** Active again after 30 or more days with none.

It's one of the Activity card's trophies, and reads the past year.

It has one level: earned or not.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [comeback]
```

[All trophies](README.md)
