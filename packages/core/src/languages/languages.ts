// Which language names may be published, and which language a file is in. Only names on GitHub Linguist's list are
// published: a file whose language isn't on it counts as Other, so a project- or client-named extension never becomes a
// published "language". The list is pinned to one Linguist release (linguist-languages.json says which, with its
// source commit) and updated by hand.
//
// A file's language comes from its name only, never its contents: an exact file name Linguist lists (Makefile,
// Dockerfile, case-sensitive), then the longest extension it lists (".blade.php" before ".php"), compared without case. When several
// languages list that extension, Linguist reads the file to choose; Tallied doesn't, so it takes the language in
// EXTENSION_OVERRIDES when there is one, then the language whose first extension it is, then a programming language
// before markup, data or prose, then the first in Linguist's order. When several list the same file name, the last two
// rules settle it. A language Linguist puts in a group counts as that group, as GitHub's own language statistics count
// it: a .tsx file is TypeScript, not TSX.

import linguist from "./linguist-languages.json" with { type: "json" };

export const OTHER_LANGUAGE = "Other";

const KNOWN: ReadonlySet<string> = new Set(linguist.names);

/** True for a name on the pinned Linguist list. Case matters: Linguist's names are exact. */
export function isKnownLanguage(name: string): boolean {
  return KNOWN.has(name);
}

/**
 * The color GitHub draws a language in (Linguist's), as lowercase #rrggbb, or undefined for a language it gives none,
 * a name not on the list, and Other. Cards take it for the language, fitted to their background, unless the card takes
 * the preset's colors or the language's logo gives it one.
 */
export function languageColor(name: string): string | undefined {
  return isKnownLanguage(name) ? FILES[name]?.color : undefined;
}

/** True for a name that may appear in a published language list: one on Linguist's list, or Other. */
export function isPublishableLanguage(name: string): boolean {
  return name === OTHER_LANGUAGE || isKnownLanguage(name);
}

/** The name as it may be published: itself when it's on the list, otherwise Other. */
export function publishedLanguage(name: string): string {
  return isKnownLanguage(name) ? name : OTHER_LANGUAGE;
}

/**
 * Common extensions several Linguist languages share, where the rule above would pick a rare one (and ".yml", which it
 * gets right, kept beside ".yaml"). Each value is the language most files with that extension are in.
 */
export const EXTENSION_OVERRIDES: Readonly<Record<string, string>> = {
  ".md": "Markdown",
  ".rs": "Rust",
  ".m": "Objective-C",
  ".yaml": "YAML",
  ".yml": "YAML",
  ".sql": "SQL",
  ".html": "HTML",
  ".txt": "Text",
  ".cfg": "INI",
  ".sc": "Scala",
};

type FileEntry = {
  type: string;
  color?: string;
  extensions?: readonly string[];
  filenames?: readonly string[];
  group?: string;
};
const FILES = linguist.files as Record<string, FileEntry>;
const TYPE_RANK: Readonly<Record<string, number>> = { programming: 0, markup: 1, data: 2, prose: 3 };
const ORDER = new Map(linguist.names.map((name, index) => [name, index]));

function buildIndexes() {
  const byFilename = new Map<string, string[]>();
  const byExtension = new Map<string, string[]>();
  for (const [name, entry] of Object.entries(FILES)) {
    for (const filename of entry.filenames ?? []) byFilename.set(filename, [...(byFilename.get(filename) ?? []), name]);
    for (const extension of entry.extensions ?? []) {
      const key = extension.toLowerCase();
      byExtension.set(key, [...(byExtension.get(key) ?? []), name]);
    }
  }
  return { byFilename, byExtension };
}

const { byFilename, byExtension } = buildIndexes();

function choose(candidates: readonly string[], extension?: string): string {
  if (extension !== undefined) {
    const override = EXTENSION_OVERRIDES[extension];
    if (override !== undefined && candidates.includes(override)) return override;
  }
  const isPrimary = (name: string) =>
    extension !== undefined && FILES[name]?.extensions?.[0]?.toLowerCase() === extension;
  return [...candidates].sort(
    (a, b) =>
      Number(isPrimary(b)) - Number(isPrimary(a)) ||
      (TYPE_RANK[FILES[a]?.type ?? ""] ?? 4) - (TYPE_RANK[FILES[b]?.type ?? ""] ?? 4) ||
      (ORDER.get(a) ?? 0) - (ORDER.get(b) ?? 0),
  )[0] as string;
}

/** The language a Linguist language counts as: its group when Linguist gives it one, itself otherwise. */
export function countedLanguage(name: string): string {
  return FILES[name]?.group ?? name;
}

/** The language a file counts as, from its path (its Linguist language, folded into its group), or Other. */
export function languageOfPath(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const named = byFilename.get(base);
  if (named !== undefined) return countedLanguage(choose(named));
  const lower = base.toLowerCase();
  // Every suffix that starts at a dot, longest first; a leading dot (".gitignore") is a name, not an extension.
  for (let dot = lower.indexOf(".", 1); dot !== -1; dot = lower.indexOf(".", dot + 1)) {
    const extension = lower.slice(dot);
    const candidates = byExtension.get(extension);
    if (candidates !== undefined) return countedLanguage(choose(candidates, extension));
  }
  return OTHER_LANGUAGE;
}
