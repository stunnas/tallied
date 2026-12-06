# Nine to Five

<img src="nine-to-five.svg" alt="Nine to Five, a trophy on the Rhythm card: 80% of commits on weekdays, 9 am to 5 pm; from 10 commits or more; one level. Earned." dir="auto">

**How it's earned:** 80% of commits on weekdays, 9 am to 5 pm.

It's one of the Rhythm card's trophies, and reads the past year.

It reads nothing from less than 10 commits or more.

It has one level: earned or not.

It counts only once `timezone` is set in `tallied.yml`, since days and hours count in UTC until then and a trophy read by hour or day would be wrong.

To show it on your profile card once you've earned it, name it in `tallied.yml` (up to three, in order):

```yaml
cards:
  trophies: [nine-to-five]
```

[All trophies](README.md)
