# Language colors and marks

The Languages card in the Signal preset, one option at a time. Each language in its own color with its logo is the default for every preset except Monochrome and High Contrast, which take the preset's colors.

## Own colors and logos

```yaml
cards:
  layout: signal
  preset: signal
  languageColors: language
  languageMarks: logo
```

<img src="logos.svg" alt="Languages card, Signal preset, own colors and logos, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="logos-narrow.svg" alt="Languages card, Signal preset, own colors and logos, narrow (410 px), with the same figures." dir="auto">

## Colored squares

Without a logo, a language whose color came from its logo takes GitHub's color for it, or a chart color where that's too close to another language's.

```yaml
cards:
  layout: signal
  preset: signal
  languageMarks: square
```

<img src="squares.svg" alt="Languages card, Signal preset, colored squares instead of logos, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="squares-narrow.svg" alt="Languages card, Signal preset, colored squares instead of logos, narrow (410 px), with the same figures." dir="auto">

## The preset's colors

```yaml
cards:
  layout: signal
  preset: signal
  languageColors: preset
```

<img src="preset-colors.svg" alt="Languages card, Signal preset, the preset&apos;s chart colors, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="preset-colors-narrow.svg" alt="Languages card, Signal preset, the preset&apos;s chart colors, narrow (410 px), with the same figures." dir="auto">

## Every logo tinted

```yaml
cards:
  layout: signal
  preset: signal
  languageLogos: recolor
```

<img src="recolored-logos.svg" alt="Languages card, Signal preset, every logo tinted in its language&apos;s color, wide (830 px). Languages, past year, by lines changed: TypeScript 46% (84,200 lines), Rust 21% (38,500 lines), Go 12% (22,000 lines), Python™ 9% (16,500 lines), Other 12% (22,000 lines). 7 languages, 183,200 lines changed in all; generated, vendored and lock files skipped." dir="auto">

<img src="recolored-logos-narrow.svg" alt="Languages card, Signal preset, every logo tinted in its language&apos;s color, narrow (410 px), with the same figures." dir="auto">

[All examples](../README.md)
