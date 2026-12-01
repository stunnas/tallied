// Reads tallied.json. The previous data file comes back from the tallied branch or from Pages, where anyone who can
// push could have changed it, so it's untrusted input: size-limited, version-checked, schema-checked and
// cross-checked before any of it is used. Messages name paths only, never values from the file.
import { type DataFile, DataFileSchema } from "./data-file.ts";
import { duplicates, type Issue, type Parsed, pointer, schemaIssues } from "./issues.ts";
import { checkVersion } from "./version.ts";

export const MAX_DATA_FILE_BYTES = 64 * 1024 * 1024;

export function readDataFile(text: string): Parsed<DataFile> {
  if (new TextEncoder().encode(text).length > MAX_DATA_FILE_BYTES) {
    return fail("", `is larger than ${MAX_DATA_FILE_BYTES} bytes`);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("", "is not valid JSON");
  }
  const version = checkVersion(
    typeof value === "object" && value !== null ? (value as Record<string, unknown>).schemaVersion : undefined,
  );
  if (version.kind === "invalid") return fail("/schemaVersion", "is missing or not a version");
  if (version.kind !== "current") {
    return fail("/schemaVersion", `is ${version.found}, ${version.kind} than this version of Tallied reads`);
  }
  const issues = schemaIssues(DataFileSchema, value);
  if (issues.length > 0) return { ok: false, issues };
  const file = value as DataFile;
  const meaning = meaningIssues(file);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: file };
}

function meaningIssues(file: DataFile): Issue[] {
  const issues: Issue[] = [];
  const groupLabels = file.settings.groups.map((g) => g.label);
  for (const { index } of duplicates(groupLabels)) {
    issues.push({ path: pointer("settings", "groups", index), message: "repeats another group's label" });
  }
  const groups = new Set(groupLabels);
  for (const { index } of duplicates(file.repos.map((r) => r.key))) {
    issues.push({ path: pointer("repos", index, "key"), message: "repeats another repo's key" });
  }
  for (const { index } of duplicates(file.repos.map((r) => r.name.toLowerCase()))) {
    issues.push({ path: pointer("repos", index, "name"), message: "repeats another repo's name" });
  }
  const repoKeys = new Set(file.repos.map((r) => r.key));

  for (const { index } of duplicates(file.days.map((row) => `${row.date} ${row.group ?? ""}`))) {
    issues.push({ path: pointer("days", index), message: "repeats another row's date and group" });
  }
  file.days.forEach((row, index) => {
    if (row.group !== null && !groups.has(row.group)) {
      issues.push({ path: pointer("days", index, "group"), message: "names a group not in settings.groups" });
    }
    issues.push(...languageIssues(row.languages, "days", index));
  });

  for (const { index } of duplicates(file.repoDays.map((row) => `${row.date} ${row.repo}`))) {
    issues.push({ path: pointer("repoDays", index), message: "repeats another row's date and repo" });
  }
  file.repoDays.forEach((row, index) => {
    if (!repoKeys.has(row.repo)) {
      issues.push({ path: pointer("repoDays", index, "repo"), message: "names a repo key not in repos" });
    }
  });

  for (const { index } of duplicates(file.months.map((row) => `${row.month} ${row.group ?? ""}`))) {
    issues.push({ path: pointer("months", index), message: "repeats another row's month and group" });
  }
  file.months.forEach((row, index) => {
    if (row.group !== null && !groups.has(row.group)) {
      issues.push({ path: pointer("months", index, "group"), message: "names a group not in settings.groups" });
    }
    issues.push(...languageIssues(row.languages, "months", index));
  });
  return issues;
}

function languageIssues(languages: readonly { name: string }[], table: string, row: number): Issue[] {
  return duplicates(languages.map((l) => l.name)).map(({ index }) => ({
    path: pointer(table, row, "languages", index),
    message: "repeats another language in this row",
  }));
}

function fail(path: string, message: string): Parsed<never> {
  return { ok: false, issues: [{ path, message }] };
}
