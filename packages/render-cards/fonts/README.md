# Card fonts

The faces Tallied's presets use, for embedding in cards. Each folder holds one family's upright TrueType files and its
license, `OFL.txt`: every family here is under the SIL Open Font License 1.1.

They're copied unchanged from [google/fonts](https://github.com/google/fonts) at the commit named in `fonts.json`, from
each family's folder under `ofl/`. `fonts.json` lists every file with its SHA-256 and its variation axes or fixed
weight; the tests check it against the files.

A card never embeds a whole file. It embeds a subset: only the characters the card draws, at one weight, with every
variation axis pinned, under a neutral name such as `f1`. The subset keeps the font's copyright and license notices
and drops its names, since some of these families reserve their names for unmodified copies.

## Updating

1. Copy the new files and `OFL.txt` from google/fonts into the family's folder, and set the commit in
   `scripts/font-manifest.ts`.
2. Run `bun packages/render-cards/scripts/font-manifest.ts` from the repo root.
3. Run the tests.
