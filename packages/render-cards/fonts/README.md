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

## Fonts for other scripts

Arabic, Hebrew, Chinese (Simplified and Traditional), Japanese, Korean and emoji come from Noto families too big to
keep here (the four CJK families alone are about 50 MB). `remote.json` pins each at the same google/fonts commit, with
its size, SHA-256, git blob ID and variation axes, and lists, in the order text falls back to them, the code points
each covers that none before it does. A run downloads one only when a card's text has a character no preset face
covers and that font does (`src/fonts/remote.ts`), and uses it only if its size and SHA-256 match.

`bun packages/render-cards/scripts/remote-fonts.ts <folder>` rewrites `remote.json` from the files downloaded into a
folder laid out like google/fonts' `ofl/`. The tests use small subsets of five of them, in `src/fonts/fixtures/`, made
with fontTools' `pyftsubset` (`--text` with the test characters, `--layout-features='*'`, `--no-hinting`), which keeps
their variation axes; like the families they come from, they're under the SIL Open Font License 1.1.

## Updating

1. Copy the new files and `OFL.txt` from google/fonts into the family's folder, and set the commit and its date in
   `scripts/font-manifest.ts`. For a new family, also add it to `FAMILIES` there.
2. Run `bun run fonts` from the repo root.
3. Compare each file's `gitBlob` with `gh api "repos/google/fonts/git/trees/<commit>:ofl/<folder>"`.
4. Run the tests.
