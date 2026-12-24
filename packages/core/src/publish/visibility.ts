// Which repos changed visibility on GitHub since the last publish, for the line above What strangers see on the
// dashboard. The run compares what it collected with the data file it last deployed to Pages (the baseline, which is
// untrusted input, so it only ever narrows what's said):
// - made public: a repo that was an anonymous row ("Private project N") in that file and is shown by name in this one.
//   Its number and name are published together, which the tallied branch's history already lets anyone work out; a
//   repo that's public but still held back (a source owner who isn't shown) isn't shown by name, so isn't named here.
// - made private: a repo that file showed by name as public that GitHub now says is private. Only the count is
//   published: the dashboard shows no private names. A repo held back because its owner left named.owners isn't
//   private on GitHub, so it doesn't count, and one that's gone or wasn't collected can't be told apart, so neither
//   does.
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
  const reposById = new Map(collected.repos.map((r) => [r.id, r]));
  const madePublic = last.anonymousRows
    .filter((row) => wasAnonymous.has(anonymousLabel(row.number)) && exposure.shown.get(row.id)?.kind === "public")
    .flatMap((row) => {
      const repo = reposById.get(row.id);
      return repo === undefined ? [] : [{ number: row.number, name: repo.name }];
    })
    .sort((a, b) => a.number - b.number);
  const wasPublic = new Set(last.repos.filter((r) => r.kind === "public").map((r) => r.name.toLowerCase()));
  const madePrivate = collected.repos.filter(
    (r) => (r.privateOnGitHub ?? r.private) && wasPublic.has(r.name.toLowerCase()),
  ).length;
  return madePublic.length === 0 && madePrivate === 0 ? undefined : { madePublic, madePrivate };
}
