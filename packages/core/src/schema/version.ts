// Which schema versions a reader accepts. Until 1.0.0 there are no outside users, so a breaking change bumps the
// minor version without a migration; from 1.0.0 a breaking change bumps the major version and ships a migration.

/** The version this build writes, for both the config and the data file. */
export const SCHEMA_VERSION = "0.1.0";

export type VersionCheck =
  | { readonly kind: "current" }
  | { readonly kind: "older"; readonly found: string }
  | { readonly kind: "newer"; readonly found: string }
  | { readonly kind: "invalid" };

const semver = /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/;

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
