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
covers and that font does, and only when the renderer is given a source for them (`src/fonts/remote.ts`); it uses a
download, or a copy kept from an earlier one, only if its size and SHA-256 match. The git blob ID isn't checked at run
time: it's there to compare a file with google/fonts' tree by hand.

`bun packages/render-cards/scripts/remote-fonts.ts <folder>` rewrites `remote.json` from the files downloaded into a
folder laid out like google/fonts' `ofl/`, at the commit in `scripts/font-manifest.ts`. The tests use small subsets of
six of them (all but Noto Sans JP), in `src/fonts/fixtures/`, made with fontTools' `pyftsubset`
(`--text-file=src/fonts/fixtures/text.txt`, `--layout-features='*'`, `--no-hinting`), which keeps their variation
axes. `text.txt` holds every text the tests draw with them, the "Card text fits" samples (`src/card/text-samples.ts`)
included, and "…". Like the families they come
from, they're under the SIL Open Font License 1.1, each with its family's `OFL.txt` beside it as
`<folder>.OFL.txt`.

## Updating

1. Copy the new files and `OFL.txt` from google/fonts into the family's folder, and set the commit and its date in
   `scripts/font-manifest.ts`. For a new family, also add it to `FAMILIES` there; for a new remote family, add it to
   `FONTS` in `scripts/remote-fonts.ts`.
2. Run `bun run fonts` from the repo root.
3. Download the seven remote files (see `remote.json` for their folders and names) from
   `https://raw.githubusercontent.com/google/fonts/<commit>/ofl/<folder>/<file>` (with the file name's `[` and `]`
   written `%5B` and `%5D`, or with `curl -g`) into a scratch folder with the same
   layout, and run `bun packages/render-cards/scripts/remote-fonts.ts <that folder>`.
4. Compare each file's `gitBlob`, in `fonts.json` and `remote.json`, with
   `gh api "repos/google/fonts/git/trees/<commit>:ofl/<folder>"`.
5. Run the tests. The fixtures don't need remaking unless a test's characters change (then add them to `text.txt`): they stay subsets of the files at
   the commit they were made from. When one is remade, copy its family's `OFL.txt` again from that same commit.
