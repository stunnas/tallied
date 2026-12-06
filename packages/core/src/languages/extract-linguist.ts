// Rebuilds linguist-languages.json from copies of GitHub Linguist's lib/linguist/languages.yml and
// lib/linguist/vendor.yml, so an update can be repeated and its result compared with the committed file. It reads local
// files only; fetching them is a separate, read-only step. To update the list:
//
// 1. Pick a Linguist release at least 14 days old, and resolve its tag to a full commit SHA.
// 2. Fetch lib/linguist/languages.yml, lib/linguist/vendor.yml, lib/linguist/generated.rb and LICENSE at that SHA, e.g. with
//    `gh api "repos/github-linguist/linguist/contents/<path>?ref=<sha>" -H "Accept: application/vnd.github.raw"`,
//    and note each file's blob SHA (the `sha` field, from the same call without the raw header).
// 3. Run `bun packages/core/src/languages/extract-linguist.ts <languages.yml> <vendor.yml> <release> <commit>
//    <languages-blob> <vendor-blob> <license-blob>`. It refuses a file whose git blob SHA isn't the one given, then
//    rewrites linguist-languages.json. Replace LINGUIST-LICENSE with the fetched LICENSE.
// 4. Update the release, the commit, the blob SHAs and the counts in languages.test.ts. When generated.rb's blob
//    differs from GENERATED_RB_BLOB in paths.ts, re-read its path-only methods and update GENERATED, its tests and the
//    blob. Check new or changed vendor patterns by hand for overlapping repeats that backtrack badly, and list any
//    rewrite in VENDOR_REWRITES, with samples in paths.test.ts; that test only times them all on paths crafted for the
//    known slow shapes. Send it all in one PR, reviewed as third-party code.
//
// From languages.yml it keeps each language's name (the top-level keys, in file order), its type, the extensions
// and file names that identify its files, its color, where it has one (the color GitHub draws the language in,
// which cards take for it), and its group, where it has one (the language GitHub counts it as in its language
// statistics, such as TypeScript for TSX); aliases and the rest are left out. A group must name another language on the
// list that has no group of its own; a language grouped under itself counts as having none. Every name must be a valid published
// language name. From vendor.yml it keeps the list of path patterns, each checked to compile as a JavaScript regular
// expression (without the u flag, as Ruby's syntax allows `\-`).

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Value } from "typebox/value";
import { type Document, isMap, isScalar, isSeq, parseDocument } from "yaml";
import { LanguageName } from "../schema/fields.ts";

const SHA = /^[0-9a-f]{40}$/;
const RELEASE = /^v[0-9]+\.[0-9]+\.[0-9]+$/;
export const LANGUAGE_TYPES = ["programming", "markup", "data", "prose"] as const;
export type LanguageType = (typeof LANGUAGE_TYPES)[number];

export interface LanguageFiles {
  readonly type: LanguageType;
  /** Linguist's color for the language, as lowercase #rrggbb, where it gives one. */
  readonly color?: string;
  readonly extensions: readonly string[];
  readonly filenames: readonly string[];
  /** The language GitHub counts this one as, where Linguist gives one. */
  readonly group?: string;
}

function parse(yamlText: string, file: string): Document {
  const document = parseDocument(yamlText, { version: "1.2", schema: "core", uniqueKeys: true });
  const error = document.errors[0];
  if (error !== undefined) throw new Error(`${file} didn't parse: ${error.code}: ${error.message}`);
  return document;
}

/** The language names, in file order. */
export function extractLanguageNames(yamlText: string): string[] {
  return Object.keys(extractLanguages(yamlText));
}

/** Each language's type, color (where it has one), extensions, file names and group (where it has one), keyed by name in file order. */
export function extractLanguages(yamlText: string): Record<string, LanguageFiles> {
  const document = parse(yamlText, "languages.yml");
  if (!isMap(document.contents)) throw new Error("languages.yml's top level isn't a mapping");
  const languages: Record<string, LanguageFiles> = {};
  for (const pair of document.contents.items) {
    const name = isScalar(pair.key) ? pair.key.value : undefined;
    if (typeof name !== "string" || !Value.Check(LanguageName, name)) {
      throw new Error("languages.yml has a top-level key that isn't a valid language name");
    }
    const entry = isMap(pair.value) ? (pair.value.toJSON() as Record<string, unknown>) : {};
    const type = entry.type;
    if (typeof type !== "string" || !(LANGUAGE_TYPES as readonly string[]).includes(type)) {
      throw new Error(`languages.yml gives ${name} no known type`);
    }
    const color = entry.color;
    if (color !== undefined && (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color))) {
      throw new Error(`languages.yml gives ${name} a color that isn't #rrggbb`);
    }
    // A language Linguist groups under itself has no group to fold into.
    const group = entry.group === name ? undefined : entry.group;
    if (group !== undefined && (typeof group !== "string" || !Value.Check(LanguageName, group))) {
      throw new Error(`languages.yml gives ${name} a group that isn't a valid language name`);
    }
    languages[name] = {
      type: type as LanguageType,
      ...(color === undefined ? {} : { color: color.toLowerCase() }),
      extensions: strings(entry.extensions, name, "extensions", (e) => /^\.[^/\s]+$/.test(e)),
      filenames: strings(entry.filenames, name, "filenames", (f) => /^[^/\s]+$/.test(f)),
      ...(group === undefined ? {} : { group }),
    };
  }
  for (const [name, entry] of Object.entries(languages)) {
    if (entry.group === undefined) continue;
    const parent = Object.hasOwn(languages, entry.group) ? languages[entry.group] : undefined;
    if (parent === undefined)
      throw new Error(`languages.yml groups ${name} under ${entry.group}, which isn't on the list`);
    if (parent.group !== undefined)
      throw new Error(`languages.yml groups ${name} under ${entry.group}, which has a group itself`);
  }
  return languages;
}

function strings(value: unknown, name: string, field: string, valid: (s: string) => boolean): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((v): v is string => typeof v === "string" && valid(v))) {
    throw new Error(`languages.yml has ${field} for ${name} that aren't plain file names`);
  }
  return value;
}

/** vendor.yml's path patterns, in file order, each checked to compile. */
export function extractVendorPatterns(yamlText: string): string[] {
  const document = parse(yamlText, "vendor.yml");
  if (!isSeq(document.contents)) throw new Error("vendor.yml's top level isn't a list");
  return document.contents.items.map((item) => {
    const pattern = isScalar(item) ? item.value : undefined;
    if (typeof pattern !== "string" || pattern === "") throw new Error("vendor.yml has an entry that isn't a pattern");
    try {
      new RegExp(pattern);
    } catch {
      throw new Error(`vendor.yml has a pattern that isn't a valid JavaScript regular expression: ${pattern}`);
    }
    return pattern;
  });
}

/** The SHA git gives a file's contents as a blob, as `git hash-object` prints it. */
export function gitBlobSha(contents: Buffer): string {
  return createHash("sha1").update(`blob ${contents.length}\0`).update(contents).digest("hex");
}

/** An error message when the file isn't the blob the update named, or undefined when it is. */
export function checkBlob(contents: Buffer, expected: string, file: string): string | undefined {
  return gitBlobSha(contents) === expected ? undefined : `${file} isn't the blob given: fetch it again at the commit`;
}

export interface LinguistSource {
  readonly release: string;
  readonly commit: string;
  readonly languagesBlob: string;
  readonly vendorBlob: string;
  readonly licenseBlob: string;
}

export function linguistFile(
  languages: Record<string, LanguageFiles>,
  vendored: readonly string[],
  source: LinguistSource,
) {
  const files: Record<
    string,
    {
      type: LanguageType;
      color?: string;
      extensions?: readonly string[];
      filenames?: readonly string[];
      group?: string;
    }
  > = {};
  for (const [name, entry] of Object.entries(languages)) {
    files[name] = {
      type: entry.type,
      ...(entry.color === undefined ? {} : { color: entry.color }),
      ...(entry.extensions.length > 0 ? { extensions: entry.extensions } : {}),
      ...(entry.filenames.length > 0 ? { filenames: entry.filenames } : {}),
      ...(entry.group === undefined ? {} : { group: entry.group }),
    };
  }
  return {
    source: `https://github.com/github-linguist/linguist/tree/${source.commit}/lib/linguist`,
    release: source.release,
    commit: source.commit,
    languagesBlob: source.languagesBlob,
    vendorBlob: source.vendorBlob,
    licenseBlob: source.licenseBlob,
    license: "MIT, see LINGUIST-LICENSE",
    names: Object.keys(languages),
    files,
    vendored,
  };
}

/** The command line's arguments, checked, or undefined when they aren't usable. */
export function parseArguments(
  args: readonly string[],
): { languagesPath: string; vendorPath: string; source: LinguistSource } | undefined {
  const [languagesPath, vendorPath, release, commit, languagesBlob, vendorBlob, licenseBlob] = args;
  if (languagesPath === undefined || vendorPath === undefined) return undefined;
  if (release === undefined || !RELEASE.test(release)) return undefined;
  if (commit === undefined || languagesBlob === undefined || vendorBlob === undefined || licenseBlob === undefined) {
    return undefined;
  }
  if (![commit, languagesBlob, vendorBlob, licenseBlob].every((sha) => SHA.test(sha))) return undefined;
  return { languagesPath, vendorPath, source: { release, commit, languagesBlob, vendorBlob, licenseBlob } };
}

if (import.meta.main) {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed === undefined) {
    console.error(
      "usage: extract-linguist.ts <languages.yml> <vendor.yml> <vX.Y.Z release> <commit> <languages-blob> <vendor-blob> <license-blob>",
    );
    process.exit(1);
  }
  const languagesText = readFileSync(parsed.languagesPath);
  const vendorText = readFileSync(parsed.vendorPath);
  const blobError =
    checkBlob(languagesText, parsed.source.languagesBlob, "languages.yml") ??
    checkBlob(vendorText, parsed.source.vendorBlob, "vendor.yml");
  if (blobError !== undefined) {
    console.error(blobError);
    process.exit(1);
  }
  const languages = extractLanguages(languagesText.toString("utf8"));
  const vendored = extractVendorPatterns(vendorText.toString("utf8"));
  const file = linguistFile(languages, vendored, parsed.source);
  writeFileSync(new URL("./linguist-languages.json", import.meta.url), `${JSON.stringify(file, null, 2)}\n`);
  console.log(
    `Wrote ${file.names.length} languages and ${vendored.length} vendor patterns from ${parsed.source.release} (${parsed.source.commit}).`,
  );
}
