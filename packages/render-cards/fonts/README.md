# Card fonts

The faces Tallied's presets use, for embedding in cards. Each folder holds one family's upright TrueType files and its
license, `OFL.txt`: every family here is under the SIL Open Font License 1.1.

They're copied unchanged from [google/fonts](https://github.com/google/fonts) at the commit named in `fonts.json`, from
each family's folder under `ofl/`. `fonts.json` lists every file with its SHA-256, its git blob ID (the ID that
repo's tree gives the same file, so a copy can be compared with upstream) and its variation axes or fixed weight; the
tests check it against the files.

Cards are meant to embed only a subset of a file, never the whole of it: only the characters the card draws, at one weight, with every
variation axis pinned, under a neutral name such as `f1`. The subset keeps the font's copyright and license notices
and drops its family and font names, since some of these families reserve their names for unmodified copies.

## Updating

1. Copy the new files and `OFL.txt` from google/fonts into the family's folder, and set the commit and its date in
   `scripts/font-manifest.ts`. For a new family, also add it to `FAMILIES` there.
2. Run `bun run fonts` from the repo root.
3. Compare each file's `gitBlob` with `gh api "repos/google/fonts/git/trees/<commit>:ofl/<folder>"`.
4. Run the tests.
