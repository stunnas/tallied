// The first checks every published JSON file Tallied reads back gets, as untrusted input: a size limit before parsing,
// valid JSON, a schema version this build reads, then its schema. Each reader (read-data-file.ts, look-file.ts) adds
// its own checks after these. A file whose version this build can't read also says how it compares.
import type { Static, TSchema } from "typebox";
import { fail, type Issue, type Parsed, schemaIssues } from "./issues.ts";
import { fileVersion, type VersionCheck, versionIssue } from "./version.ts";

/** A published file's read: its value, or its problems, with how its version compares when that's why. */
export type FileRead<T> =
  | Parsed<T>
  | { readonly ok: false; readonly issues: Issue[]; readonly version: Exclude<VersionCheck["kind"], "current"> };

export function readJsonFile<S extends TSchema>(text: string, maxBytes: number, schema: S): FileRead<Static<S>> {
  if (new TextEncoder().encode(text).length > maxBytes) return fail("", `is larger than ${maxBytes} bytes`);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return fail("", "is not valid JSON");
    throw error;
  }
  const version = fileVersion(value);
  const issue = versionIssue(version);
  if (issue !== undefined && version.kind !== "current") return { ok: false, issues: [issue], version: version.kind };
  const issues = schemaIssues(schema, value);
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: value as Static<S> };
}
