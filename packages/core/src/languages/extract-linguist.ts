// Rebuilds linguist-languages.json from a copy of GitHub Linguist's lib/linguist/languages.yml, so an update can be
// repeated and its result compared with the committed file. It reads local files only; fetching them is a separate,
// read-only step. To update the list:
//
// 1. Pick a Linguist release at least 14 days old, and resolve its tag to a full commit SHA.
// 2. Fetch lib/linguist/languages.yml and LICENSE at that SHA, for example with
//    `gh api "repos/github-linguist/linguist/contents/<path>?ref=<sha>" -H "Accept: application/vnd.github.raw"`,
//    and note each file's blob SHA (the `sha` field without the raw header). `git hash-object <file>` must give the
//    same SHA for the copy you fetched.
// 3. Run `bun packages/core/src/languages/extract-linguist.ts <languages.yml> <release> <commit> <yml-blob>
//    <license-blob>`; it rewrites linguist-languages.json. Replace LINGUIST-LICENSE with the fetched LICENSE.
// 4. Update the release, commit and name count in languages.test.ts, and send the JSON, the license and the test in one
//    PR, reviewed as third-party code.
//
// The names are the top-level keys of languages.yml: each is one language's name. Aliases, extensions and other
// fields are left out.

import { readFileSync, writeFileSync } from "node:fs";
import { parseDocument } from "yaml";

export function extractLanguageNames(yamlText: string): string[] {
  const document = parseDocument(yamlText, { version: "1.2", schema: "core", uniqueKeys: true });
  if (document.errors.length > 0) throw new Error(`languages.yml didn't parse: ${document.errors[0]?.code}`);
  const value: unknown = document.toJS();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("languages.yml's top level isn't a mapping");
  }
  return Object.keys(value);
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

if (import.meta.main) {
  const [path, release, commit, languagesBlob, licenseBlob] = process.argv.slice(2);
  const sha = /^[0-9a-f]{40}$/;
  if (
    path === undefined ||
    release === undefined ||
    !sha.test(commit ?? "") ||
    !sha.test(languagesBlob ?? "") ||
    !sha.test(licenseBlob ?? "")
  ) {
    console.error("usage: extract-linguist.ts <languages.yml> <release> <commit> <yml-blob> <license-blob>");
    process.exit(1);
  }
  const names = extractLanguageNames(readFileSync(path, "utf8"));
  const file = linguistFile(names, {
    release,
    commit: commit as string,
    languagesBlob: languagesBlob as string,
    licenseBlob: licenseBlob as string,
  });
  writeFileSync(new URL("./linguist-languages.json", import.meta.url), `${JSON.stringify(file, null, 2)}\n`);
  console.log(`Wrote ${names.length} names from ${release} (${commit}).`);
}
