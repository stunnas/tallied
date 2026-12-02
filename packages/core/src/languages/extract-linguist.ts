// Rebuilds linguist-languages.json from a copy of GitHub Linguist's lib/linguist/languages.yml, so an update can be
// repeated and its result compared with the committed file. It reads local files only; fetching them is a separate,
// read-only step. To update the list:
//
// 1. Pick a Linguist release at least 14 days old, and resolve its tag to a full commit SHA.
// 2. Fetch lib/linguist/languages.yml and LICENSE at that SHA, for example with
//    `gh api "repos/github-linguist/linguist/contents/<path>?ref=<sha>" -H "Accept: application/vnd.github.raw"`,
//    and note each file's blob SHA (the `sha` field, from the same call without the raw header).
// 3. Run `bun packages/core/src/languages/extract-linguist.ts <languages.yml> <release> <commit> <yml-blob>
//    <license-blob>`. It refuses a languages.yml whose git blob SHA isn't <yml-blob>, then rewrites
//    linguist-languages.json. Replace LINGUIST-LICENSE with the fetched LICENSE.
// 4. Update the release, the commit, both blob SHAs and the name count in languages.test.ts, and send the JSON, the
//    license and the test in one PR, reviewed as third-party code.
//
// The names are the top-level keys of languages.yml, in file order: each is one language's name. Aliases, extensions
// and other fields are left out. Every name must be a valid published language name.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Value } from "typebox/value";
import { isMap, isScalar, parseDocument } from "yaml";
import { LanguageName } from "../schema/fields.ts";

const SHA = /^[0-9a-f]{40}$/;
const RELEASE = /^v[0-9]+\.[0-9]+\.[0-9]+$/;

export function extractLanguageNames(yamlText: string): string[] {
  const document = parseDocument(yamlText, { version: "1.2", schema: "core", uniqueKeys: true });
  const error = document.errors[0];
  if (error !== undefined) throw new Error(`languages.yml didn't parse: ${error.code}: ${error.message}`);
  if (!isMap(document.contents)) throw new Error("languages.yml's top level isn't a mapping");
  return document.contents.items.map((pair) => {
    const name = isScalar(pair.key) ? pair.key.value : undefined;
    if (typeof name !== "string" || !Value.Check(LanguageName, name)) {
      throw new Error("languages.yml has a top-level key that isn't a valid language name");
    }
    return name;
  });
}

/** The SHA git gives a file's contents as a blob, as `git hash-object` prints it. */
export function gitBlobSha(contents: Buffer): string {
  return createHash("sha1").update(`blob ${contents.length}\0`).update(contents).digest("hex");
}

/** An error message when the file isn't the blob the update named, or undefined when it is. */
export function checkLanguagesBlob(contents: Buffer, expected: string): string | undefined {
  return gitBlobSha(contents) === expected
    ? undefined
    : "languages.yml isn't the blob given: fetch it again at the commit";
}

export interface LinguistSource {
  readonly release: string;
  readonly commit: string;
  readonly languagesBlob: string;
  readonly licenseBlob: string;
}

export function linguistFile(names: readonly string[], source: LinguistSource) {
  return {
    source: `https://github.com/github-linguist/linguist/blob/${source.commit}/lib/linguist/languages.yml`,
    release: source.release,
    commit: source.commit,
    languagesBlob: source.languagesBlob,
    licenseBlob: source.licenseBlob,
    license: "MIT, see LINGUIST-LICENSE",
    names,
  };
}

/** The command line's arguments, checked, or undefined when they aren't usable. */
export function parseArguments(args: readonly string[]): { path: string; source: LinguistSource } | undefined {
  const [path, release, commit, languagesBlob, licenseBlob] = args;
  if (path === undefined || release === undefined || !RELEASE.test(release)) return undefined;
  if (commit === undefined || languagesBlob === undefined || licenseBlob === undefined) return undefined;
  if (![commit, languagesBlob, licenseBlob].every((sha) => SHA.test(sha))) return undefined;
  return { path, source: { release, commit, languagesBlob, licenseBlob } };
}

if (import.meta.main) {
  const parsed = parseArguments(process.argv.slice(2));
  if (parsed === undefined) {
    console.error("usage: extract-linguist.ts <languages.yml> <vX.Y.Z release> <commit> <yml-blob> <license-blob>");
    process.exit(1);
  }
  const contents = readFileSync(parsed.path);
  const blobError = checkLanguagesBlob(contents, parsed.source.languagesBlob);
  if (blobError !== undefined) {
    console.error(blobError);
    process.exit(1);
  }
  const names = extractLanguageNames(contents.toString("utf8"));
  const file = linguistFile(names, parsed.source);
  writeFileSync(new URL("./linguist-languages.json", import.meta.url), `${JSON.stringify(file, null, 2)}\n`);
  console.log(`Wrote ${names.length} names from ${parsed.source.release} (${parsed.source.commit}).`);
}
