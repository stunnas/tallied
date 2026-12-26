// Names and reviews, worked out apart from the page so they can be tested: the owners whose public repos show by name,
// the private repos shown by name, the checks on a login or an ID typed to add, and the edits each control makes to
// tallied.yml.
//
// An owner is checked on GitHub once typing pauses (github-api.ts's accountOf), and Add waits for that answer; the run
// itself checks only a login's form, and holds a new owner for approval. A private repo by its ID is checked by form
// only, as Settings never reads a private repo. tallied.json lists a named repo by its name
// and its approved settings by its ID, but nothing pairs the two, so signed in, Settings lists named repos by ID and
// lists below them the names the last publish showed; signed out, by those names only.
import { anonymousLabel, type DataFile, GITHUB_LOGIN, REPO_NODE_ID } from "@tallied/core";
import type { ConfigEdit } from "@tallied/core/edit-config";
import type { AccountCheck } from "./github-api.ts";
import type { Shown } from "./settings-draft.ts";
import type { Rows } from "./settings-rows.ts";

/** An owner as Names and reviews lists it. */
export interface OwnerView {
  readonly login: string;
  /** Its place in tallied.yml's list, which edits go by; undefined signed out. */
  readonly index: number | undefined;
  /** Whether the file as opened had it, or the draft added it. */
  readonly state: "kept" | "added";
  /** How many of its public repos the last publish showed by name. */
  readonly published: number;
}

/** A private repo shown by name, as Names and reviews lists it on a draft. */
export interface NamedView {
  readonly id: string;
  readonly index: number;
  readonly state: "kept" | "added";
}

/** A named private repo the last publish showed, by its name and figures, as tallied.json has it. */
export interface PublishedName {
  readonly name: string;
  readonly figures: string | undefined;
}

export interface Names {
  readonly owners: readonly OwnerView[];
  /** The draft's named repos by ID; empty signed out, where Settings never shows one. */
  readonly repos: readonly NamedView[];
  /** The named private repos the last publish showed, by name. */
  readonly published: readonly PublishedName[];
}

/**
 * An owner's key: its login in lower case, as GitHub matches logins. Marks, summary changes and the view all match an
 * owner by it, so each builds it here.
 */
export const ownerKey = (login: string): string => login.toLowerCase();

/**
 * The owners and named repos Names and reviews lists: the draft's (or, signed out, the published ones), each marked
 * new when the file as opened didn't have it.
 */
export function namesOf(
  shown: Shown,
  opened: Shown | undefined,
  file: DataFile,
  /** settings-rows.ts's dayFigures(file), which a page works out once per file rather than on every edit. */
  figures: ReadonlyMap<string, string>,
): Names {
  const owned = (login: string) =>
    file.repos.filter((repo) => repo.kind === "public" && ownerKey(repo.name.split("/")[0] ?? "") === ownerKey(login))
      .length;
  const hadOwner = new Set(opened?.namedOwners.map(ownerKey));
  const hadRepo = new Set(opened?.namedRepos);
  return {
    owners: shown.namedOwners.map((login, index) => ({
      login,
      index: shown.editable ? index : undefined,
      state: opened === undefined || hadOwner.has(ownerKey(login)) ? "kept" : "added",
      published: owned(login),
    })),
    repos: (shown.namedRepos ?? []).map((id, index) => ({
      id,
      index,
      state: opened === undefined || hadRepo.has(id) ? "kept" : "added",
    })),
    published: file.repos
      .filter((repo) => repo.kind === "named")
      .map((repo) => ({ name: repo.name, figures: figures.get(repo.key) })),
  };
}

/** Why `typed` can't be added as an owner, or undefined when it can: what can be told before asking GitHub. */
export function ownerProblem(typed: string, names: Names, siteOwner: string | undefined): string | undefined {
  const login = typed.trim();
  if (login === "") return "Type a login first.";
  if (!GITHUB_LOGIN.test(login))
    return "That isn't a GitHub login: letters, digits and single hyphens, up to 39 characters.";
  if (names.owners.some((owner) => ownerKey(owner.login) === ownerKey(login))) return `${login} is already listed.`;
  if (siteOwner !== undefined && ownerKey(siteOwner) === ownerKey(login))
    return "That's this site's own account: its public repos always show by name.";
  return undefined;
}

/** Why `typed` can't be added as a named repo, or undefined when it can. */
export function namedProblem(typed: string, names: Names, rows: Rows): string | undefined {
  const id = typed.trim();
  if (id === "") return "Type a repo's ID first.";
  if (!REPO_NODE_ID.test(id))
    return "That isn't a repo's ID. It starts R_, as in the command's list; a name or a link doesn't work here.";
  if (names.repos.some((repo) => repo.id === id)) return "That repo is already shown by name.";
  const row = rows.rows.find((each) => each.id === id);
  if (row !== undefined)
    return row.index === undefined
      ? `That repo is ${anonymousLabel(row.number)}, removed in this draft. Naming it would tie that row's published figures to its name.`
      : `That repo is ${anonymousLabel(row.number)}, an anonymous row. A repo is either named or anonymous.`;
  return undefined;
}

/** The edit adding an owner at the end of the list; check it with ownerProblem first. */
export const addOwnerEdits = (typed: string, count: number): ConfigEdit[] => [
  { path: ["named", "owners", count], value: typed.trim() },
];

/** The edit adding a private repo by its ID at the end of the list; check it with namedProblem first. */
export const addNamedEdits = (typed: string, count: number): ConfigEdit[] => [
  { path: ["named", "repos", count], value: typed.trim() },
];

/** The edit taking an owner off, by its place in the list. */
export const removeOwnerEdits = (index: number): ConfigEdit[] => [{ path: ["named", "owners", index] }];

/** The edit taking a named repo off, by its place in the list. */
export const removeNamedEdits = (index: number): ConfigEdit[] => [{ path: ["named", "repos", index] }];

/** The edit turning first-review times on, or off, which takes the setting out, as off is its default. */
export const reviewTimesEdits = (on: boolean): ConfigEdit[] => [
  on ? { path: ["firstReviewTimes"], value: true } : { path: ["firstReviewTimes"] },
];

/** What GitHub said of a login typed to add as an owner, or that it's being asked. */
export type Account = { readonly state: "checking" } | AccountCheck;

/**
 * Why `typed` can't be added as an owner once GitHub has answered about it, or undefined when it can: the page's own
 * checks, then an account GitHub says doesn't exist. One GitHub couldn't check can still be added, since a new owner
 * waits for a run you approve.
 */
export function addOwnerProblem(
  typed: string,
  names: Names,
  siteOwner: string | undefined,
  account: AccountCheck,
): string | undefined {
  return (
    ownerProblem(typed, names, siteOwner) ?? (account.state === "none" ? accountText(typed.trim(), account) : undefined)
  );
}

/** An account's check in words, for the line under the field. */
export function accountText(login: string, account: Account): string {
  switch (account.state) {
    case "checking":
      return `Checking ${login} on GitHub…`;
    case "found":
      return `${login} is ${account.kind === "organization" ? "an organization" : "a user"} on GitHub. Its public repos show by name after a run you approve.`;
    case "none":
      return `No GitHub account is named ${login}.`;
    case "unknown":
      return `${account.problem} You can still add it: a new owner waits for a run you approve.`;
  }
}
