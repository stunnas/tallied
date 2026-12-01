// Reads tallied.yml: YAML in, a checked and defaulted config out, or every problem found.
import { parseDocument } from "yaml";
import { type Config, ConfigSchema, type ResolvedConfig, resolveConfig } from "./config.ts";
import { duplicates, type Issue, type Parsed, pointer, schemaIssues } from "./issues.ts";
import { checkVersion } from "./version.ts";

/** Larger than any real config; a bigger file is refused before it's parsed. */
export const MAX_CONFIG_BYTES = 256 * 1024;

export function readConfig(text: string): Parsed<ResolvedConfig> {
  if (new TextEncoder().encode(text).length > MAX_CONFIG_BYTES) {
    return fail("", `is larger than ${MAX_CONFIG_BYTES} bytes`);
  }
  // YAML 1.2 core schema only (no custom tags), duplicate keys rejected, and no aliases, which a config never needs
  // and which can expand a small file into a huge one.
  const document = parseDocument(text, { version: "1.2", schema: "core", uniqueKeys: true, merge: false });
  // Warnings count too: an unknown tag, for example, would otherwise quietly become a plain string.
  const problems = [...document.errors, ...document.warnings];
  if (problems.length > 0) {
    // The code and position, not the parser's message, which quotes the line.
    return {
      ok: false,
      issues: problems.map((problem) => ({ path: "", message: `YAML ${problem.code}${where(problem.linePos)}` })),
    };
  }
  let value: unknown;
  try {
    value = document.toJS({ maxAliasCount: 0 });
  } catch {
    return fail("", "uses YAML aliases (&anchor and *alias), which tallied.yml doesn't allow");
  }

  const version = checkVersion(isRecord(value) ? value.schemaVersion : undefined);
  if (version.kind === "invalid") return fail("/schemaVersion", "is missing or not a version such as 0.1.0");
  if (version.kind !== "current") {
    return fail("/schemaVersion", `is ${version.found}, ${version.kind} than this version of Tallied reads`);
  }

  const issues = schemaIssues(ConfigSchema, value);
  if (issues.length > 0) return { ok: false, issues };
  const config = value as Config;
  const meaning = meaningIssues(config);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: resolveConfig(config) };
}

/** Rules a JSON Schema can't express: references between fields, uniqueness, and a real time zone. */
function meaningIssues(config: Config): Issue[] {
  const issues: Issue[] = [];
  for (const { value, index } of duplicates(config.sources.map((s) => s.label))) {
    issues.push({ path: pointer("sources", index, "label"), message: `repeats the source label ${value}` });
  }
  for (const { value, index } of duplicates(config.sources.map((s) => s.secret))) {
    issues.push({ path: pointer("sources", index, "secret"), message: `repeats the secret name ${value}` });
  }
  const labels = new Set(config.sources.map((s) => s.label));
  const groups = config.groups ?? [];
  for (const { index } of duplicates(groups.map((g) => g.label))) {
    issues.push({ path: pointer("groups", index, "label"), message: "repeats another group's label" });
  }
  groups.forEach((group, g) => {
    (group.sources ?? []).forEach((label, s) => {
      if (!labels.has(label)) {
        issues.push({ path: pointer("groups", g, "sources", s), message: `names no source in sources (${label})` });
      }
    });
    for (const { index } of duplicates(group.sources ?? [])) {
      issues.push({ path: pointer("groups", g, "sources", index), message: "lists this source twice" });
    }
    for (const { index } of duplicates(group.repos ?? [])) {
      issues.push({ path: pointer("groups", g, "repos", index), message: "lists this repo twice" });
    }
    if ((group.sources ?? []).length === 0 && (group.repos ?? []).length === 0) {
      issues.push({ path: pointer("groups", g), message: "has no sources and no repos" });
    }
  });
  const anonymous = config.private?.anonymousRows ?? [];
  const named = config.named?.repos ?? [];
  for (const { index } of duplicates(anonymous)) {
    issues.push({ path: pointer("private", "anonymousRows", index), message: "lists this repo twice" });
  }
  for (const { index } of duplicates(named)) {
    issues.push({ path: pointer("named", "repos", index), message: "lists this repo twice" });
  }
  const namedSet = new Set(named);
  anonymous.forEach((id, index) => {
    if (namedSet.has(id)) {
      issues.push({
        path: pointer("private", "anonymousRows", index),
        message: "is also in named.repos; a repo is either named or anonymous",
      });
    }
  });
  for (const { index } of duplicates((config.named?.owners ?? []).map((o) => o.toLowerCase()))) {
    issues.push({ path: pointer("named", "owners", index), message: "lists this owner twice" });
  }
  if (config.timezone !== undefined && !isTimeZone(config.timezone)) {
    issues.push({ path: "/timezone", message: "is not a time zone this runtime knows" });
  }
  return issues;
}

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function where(linePos: readonly { line: number; col: number }[] | undefined): string {
  const start = linePos?.[0];
  return start === undefined ? "" : ` at line ${start.line}, column ${start.col}`;
}

function fail(path: string, message: string): Parsed<never> {
  return { ok: false, issues: [{ path, message }] };
}
