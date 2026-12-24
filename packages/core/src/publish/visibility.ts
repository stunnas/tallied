// Which repos changed visibility on GitHub since the last publish, for the dashboard, which shows it in a coming
// release. The run compares what it collected with the data file it last deployed to Pages (the baseline), which is
// untrusted input:
// - made public: a repo that was an anonymous row ("Private project N") in that file and is shown by name in this one,
//   listed with its number and name. The name comes from this run, never the baseline, and a repo that's public but
//   still held back (a source owner who isn't shown) isn't shown by name, so isn't named here. The pairing is only as
//   true as the baseline's labels: a forged file can pair a public repo with a wrong number, though not reveal more.
//   The tallied branch's history already lets anyone work out the true pairing.
// - made private: a repo that file listed as public, by its node ID, that GitHub now says is private; only the count
//   is published, as the dashboard shows no private names. Matching by ID, not name, means a forged file listing
//   guessed names learns nothing, and a public repo deleted and made again as private under its name isn't counted. A
//   repo held back because its owner left named.owners isn't private on GitHub, so it doesn't count, and one that's
//   gone or wasn't collected can't be told apart, so neither does.
// A file from before schema version 0.10.0 can't be read, so the first run after that update lists nothing.
import type { DataFile, DataFileRepo } from "../schema/data-file.ts";
import { anonymousLabel } from "../schema/fields.ts";
import type { Collected } from "./collected.ts";
import type { Exposure } from "./exposure.ts";

/** What the last publish showed: its repo rows and its anonymous rows' IDs and numbers. */
export interface LastPublish {
  readonly repos: readonly DataFileRepo[];
  readonly anonymousRows: readonly { readonly id: string; readonly number: number }[];
}

export type VisibilityChanges = NonNullable<DataFile["visibility"]>;

/** The visibility changes since `last`, or undefined when there's no last publish or nothing changed. */
export function visibilityChanges(
  collected: Collected,
  exposure: Exposure,
  last: LastPublish | undefined,
): VisibilityChanges | undefined {
  if (last === undefined) return undefined;
  const wasAnonymous = new Set(last.repos.filter((r) => r.kind === "anonymous").map((r) => r.name));
  const madePublic = last.anonymousRows
    .flatMap((row) => {
      const shown = exposure.shown.get(row.id);
      return wasAnonymous.has(anonymousLabel(row.number)) && shown?.kind === "public"
        ? [{ number: row.number, name: shown.name }]
        : [];
    })
    .sort((a, b) => a.number - b.number);
  const wasPublic = new Set(last.repos.flatMap((r) => (r.kind === "public" && r.id !== undefined ? [r.id] : [])));
  const madePrivate = collected.repos.filter((r) => (r.privateOnGitHub ?? r.private) && wasPublic.has(r.id)).length;
  return madePublic.length === 0 && madePrivate === 0 ? undefined : { madePublic, madePrivate };
}
