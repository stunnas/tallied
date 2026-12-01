// Problems found while reading a config or data file, in one shape for every check.
import type { TSchema } from "typebox";
import { Value } from "typebox/value";

/** One problem: where it is (a JSON Pointer into the file) and what's wrong. Never the offending value itself. */
export interface Issue {
  readonly path: string;
  readonly message: string;
}

export type Parsed<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly issues: Issue[] };

/**
 * Validates `value` against `schema` with TypeBox's value checker, which interprets the schema and generates no code,
 * so it also runs where a content policy blocks `eval` (the dashboard). Messages come from the schema, never the value.
 */
export function schemaIssues(schema: TSchema, value: unknown): Issue[] {
  if (Value.Check(schema, value)) return [];
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const error of Value.Errors(schema, value)) {
    // anyOf failures repeat once per branch; the summary line for the field is enough.
    if (error.keyword === "boolean") continue;
    const key = `${error.instancePath}\n${error.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ path: error.instancePath, message: error.message });
  }
  return issues.length > 0 ? issues : [{ path: "", message: "does not match the schema" }];
}

/** Escapes one key for a JSON Pointer path (RFC 6901). */
export function pointer(...keys: readonly (string | number)[]): string {
  return keys.map((key) => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");
}

/** Returns the values that occur more than once, each with the index of its second occurrence. */
export function duplicates<T>(items: readonly T[]): { value: T; index: number }[] {
  const seen = new Set<T>();
  const found: { value: T; index: number }[] = [];
  items.forEach((value, index) => {
    if (seen.has(value)) found.push({ value, index });
    seen.add(value);
  });
  return found;
}
