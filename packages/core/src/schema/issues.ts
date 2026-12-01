// Problems found while reading a config or data file, in one shape for every check.
import type { TSchema } from "typebox";
import { Value } from "typebox/value";

/**
 * One problem: where it is (a JSON Pointer into the file) and what's wrong. Messages never contain a value read from
 * the file; the path says which field it is.
 */
export interface Issue {
  readonly path: string;
  readonly message: string;
}

export type Parsed<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: Issue[] };

export function fail(path: string, message: string): Parsed<never> {
  return { ok: false, issues: [{ path, message }] };
}

/**
 * Validates `value` against `schema` with TypeBox's value checker, which interprets the schema instead of generating
 * code, so it can run where a content policy blocks `eval`. Messages come from the schema, never the value.
 */
export function schemaIssues(schema: TSchema, value: unknown): Issue[] {
  if (Value.Check(schema, value)) return [];
  const errors = Value.Errors(schema, value);
  // A field that matches no branch of an anyOf gets one error per branch plus a summary; keep only the summary.
  const anyOfPaths = new Set(errors.filter((e) => e.keyword === "anyOf").map((e) => e.instancePath));
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const error of errors) {
    if (error.keyword === "boolean") continue; // repeats additionalProperties: false
    if (error.keyword !== "anyOf" && anyOfPaths.has(error.instancePath)) continue;
    const message = error.keyword === "anyOf" ? "matches none of the allowed forms" : error.message;
    const key = `${error.instancePath}\n${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ path: error.instancePath, message });
  }
  return issues.length > 0 ? issues : [{ path: "", message: "does not match the schema" }];
}

/** Escapes keys into a JSON Pointer path (RFC 6901). */
export function pointer(...keys: readonly (string | number)[]): string {
  return keys.map((key) => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");
}

/** One issue for each item whose key repeats an earlier item's key, at that item's path. */
export function repeatIssues<T>(
  items: readonly T[],
  key: (item: T) => string,
  path: (index: number) => string,
  message: string,
): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  items.forEach((item, index) => {
    const k = key(item);
    if (seen.has(k)) issues.push({ path: path(index), message });
    seen.add(k);
  });
  return issues;
}
