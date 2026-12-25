// Which schema versions a reader accepts. Until 1.0.0 there are no outside users, so a change to either file's fields
// (a breaking one, or a new field) bumps the minor version without a migration; from 1.0.0 a breaking change bumps the
// major version and ships a migration. A release that publishes more with no setting to approve it by bumps it too,
// so the next run waits for the owner's approval (publish/widening.ts).
import type { Issue } from "./issues.ts";

/** The version this build writes, for both the config and the data file. */
export const SCHEMA_VERSION = "0.11.0";

/** major.minor.patch, each part without leading zeros and at most four digits. */
export const SEMVER_PATTERN = "^(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})$";

export type VersionCheck =
  | { readonly kind: "current" }
  | { readonly kind: "older"; readonly found: string }
  | { readonly kind: "newer"; readonly found: string }
  | { readonly kind: "invalid" };

const semver = new RegExp(SEMVER_PATTERN);

function parts(version: string): readonly [number, number] | undefined {
  const match = semver.exec(version);
  if (match === null) return undefined;
  return [Number(match[1]), Number(match[2])];
}

/**
 * Compares a file's version with the version this build reads (`ours`, normally SCHEMA_VERSION).
 * Patch versions never change a file's shape, so they're ignored. Before 1.0.0 the minor version must match;
 * from 1.0.0 the major version must match and a file's minor version may be lower (minor versions only add).
 * A newer file is never read: its fields could mean something this build doesn't know.
 */
export function checkVersion(found: unknown, ours: string = SCHEMA_VERSION): VersionCheck {
  const mine = parts(ours);
  if (mine === undefined) throw new Error(`The build's own schema version is invalid: ${ours}`);
  if (typeof found !== "string") return { kind: "invalid" };
  const theirs = parts(found);
  if (theirs === undefined) return { kind: "invalid" };
  const [major, minor] = theirs;
  const [myMajor, myMinor] = mine;
  if (major !== myMajor) return major > myMajor ? { kind: "newer", found } : { kind: "older", found };
  if (major === 0) {
    if (minor === myMinor) return { kind: "current" };
    return minor > myMinor ? { kind: "newer", found } : { kind: "older", found };
  }
  return minor > myMinor ? { kind: "newer", found } : { kind: "current" };
}

/** How a parsed file's `schemaVersion` compares with this build's: invalid when it's missing or isn't a version, or the
 * file isn't an object. */
export function fileVersion(file: unknown): VersionCheck {
  const found =
    typeof file === "object" && file !== null && !Array.isArray(file) ? Reflect.get(file, "schemaVersion") : undefined;
  return checkVersion(found);
}

/** The issue for a version this build can't read (from fileVersion), or undefined when it can. */
export function versionIssue(version: VersionCheck): Issue | undefined {
  switch (version.kind) {
    case "current":
      return undefined;
    case "invalid":
      return { path: "/schemaVersion", message: `is missing or not a version such as ${SCHEMA_VERSION}` };
    default:
      return {
        path: "/schemaVersion",
        message: `is ${version.kind} than this version of Tallied reads (${SCHEMA_VERSION})`,
      };
  }
}
