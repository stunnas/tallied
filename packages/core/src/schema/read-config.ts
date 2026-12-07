// Reads tallied.yml: YAML in, a checked and defaulted config out, or the problems found. Checks run in stages (size,
// YAML, version, schema, then the rules between fields), and a stage's problems are reported before later stages run.
import { isAlias, parseDocument, visit } from "yaml";
import { countedLanguage, isKnownLanguage, OTHER_LANGUAGE } from "../languages/languages.ts";
import { TROPHY_IDS } from "../trophies/trophies.ts";
import { type Config, ConfigSchema, groupLabels, type ResolvedConfig, resolveConfig } from "./config.ts";
import { fail, type Issue, type Parsed, pointer, repeatIssues, schemaIssues } from "./issues.ts";
import { isTimeZone, publishingIssues, repoKey } from "./rules.ts";
import { fileVersion, versionIssue } from "./version.ts";

/** Larger than any real config; a bigger file is refused before it's parsed. */
export const MAX_CONFIG_BYTES = 256 * 1024;

export function readConfig(text: string): Parsed<ResolvedConfig> {
  if (new TextEncoder().encode(text).length > MAX_CONFIG_BYTES) {
    return fail("", `is larger than ${MAX_CONFIG_BYTES} bytes`);
  }
  // YAML 1.2 core schema only (no custom tags), duplicate keys rejected.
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
  // A config never needs aliases, and they can expand a small file into a huge one.
  let aliases = 0;
  visit(document, (_, node) => {
    if (isAlias(node)) aliases += 1;
  });
  if (aliases > 0) return fail("", "uses YAML aliases (&anchor and *alias), which tallied.yml doesn't allow");
  const value: unknown = document.toJS({ maxAliasCount: 0 });

  const version = versionIssue(fileVersion(value));
  if (version !== undefined) return { ok: false, issues: [version] };
  const issues = schemaIssues(ConfigSchema, value);
  if (issues.length > 0) return { ok: false, issues };
  const config = value as Config;
  const meaning = meaningIssues(config);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: resolveConfig(config) };
}

/** Rules a JSON Schema can't express: references between fields, repeats, and a real time zone. */
function meaningIssues(config: Config): Issue[] {
  const groups = config.groups ?? [];
  const issues: Issue[] = [
    ...publishingIssues(
      {
        sources: config.sources.map((s) => s.label),
        anonymousRows: config.private?.anonymousRows ?? [],
        namedRepos: config.named?.repos ?? [],
        namedOwners: config.named?.owners ?? [],
      },
      {
        source: (i) => pointer("sources", i, "label"),
        anonymousRow: (i) => pointer("private", "anonymousRows", i, "id"),
        anonymousNumber: (i) => pointer("private", "anonymousRows", i, "number"),
        namedRepo: (i) => pointer("named", "repos", i),
        namedOwner: (i) => pointer("named", "owners", i),
      },
    ),
    ...repeatIssues(
      config.sources,
      (s) => s.secret,
      (i) => pointer("sources", i, "secret"),
      "repeats another source's secret",
    ),
    ...repeatIssues(
      groups,
      (g) => g.label,
      (i) => pointer("groups", i, "label"),
      "repeats another group's label",
    ),
    ...repeatIssues(
      config.cards?.trophies ?? [],
      (id) => id,
      (i) => pointer("cards", "trophies", i),
      "repeats another trophy",
    ),
  ];
  for (const name of Object.keys(config.cards?.languageColorOverrides ?? {})) {
    if (!isKnownLanguage(name) && name !== OTHER_LANGUAGE) {
      issues.push({
        path: pointer("cards", "languageColorOverrides", name),
        message: "isn't a language name Linguist gives, or Other",
      });
    } else if (name !== OTHER_LANGUAGE && countedLanguage(name) !== name) {
      // A language in a Linguist group is counted as its group, so its own name never reaches a card.
      issues.push({
        path: pointer("cards", "languageColorOverrides", name),
        message: `counts as ${countedLanguage(name)}, its Linguist group; set the color there`,
      });
    }
  }
  (config.cards?.trophies ?? []).forEach((id, i) => {
    if (!TROPHY_IDS.includes(id)) issues.push({ path: pointer("cards", "trophies", i), message: "isn't a trophy" });
  });
  const labels = new Set(config.sources.map((s) => s.label));
  groups.forEach((group, g) => {
    const sources = group.sources ?? [];
    const repos = group.repos ?? [];
    sources.forEach((label, s) => {
      if (!labels.has(label)) {
        issues.push({ path: pointer("groups", g, "sources", s), message: "names no source in sources" });
      }
    });
    issues.push(
      ...repeatIssues(
        sources,
        (s) => s,
        (i) => pointer("groups", g, "sources", i),
        "lists this source twice",
      ),
    );
    issues.push(...repeatIssues(repos, repoKey, (i) => pointer("groups", g, "repos", i), "lists this repo twice"));
    if (sources.length === 0 && repos.length === 0) {
      issues.push({ path: pointer("groups", g), message: "has no sources and no repos" });
    }
  });
  // A group card names a group tallied.yml lists (or the one group there is when it lists none); a card for the same
  // group or repo twice would be drawn twice. The same repo given once as owner/name and once by node ID can't be seen
  // here: the run that draws scoped cards drops the repeat once it has resolved both (action's draw-cards.ts).
  const groupNames = new Set(groupLabels(config));
  const scoped = config.cards?.scoped ?? [];
  scoped.forEach((entry, i) => {
    if ("group" in entry && !groupNames.has(entry.group)) {
      issues.push({ path: pointer("cards", "scoped", i, "group"), message: "names no group in groups" });
    }
  });
  issues.push(
    ...repeatIssues(
      scoped,
      (entry) => `${entry.card} ${"group" in entry ? `group ${entry.group}` : `repo ${repoKey(entry.repo)}`}`,
      (i) => pointer("cards", "scoped", i),
      "repeats another scoped card",
    ),
  );
  if (config.timezone !== undefined && !isTimeZone(config.timezone)) {
    issues.push({ path: "/timezone", message: "is not a time zone this runtime knows" });
  }
  return issues;
}

function where(linePos: readonly { line: number; col: number }[] | undefined): string {
  const start = linePos?.[0];
  return start === undefined ? "" : ` at line ${start.line}, column ${start.col}`;
}
