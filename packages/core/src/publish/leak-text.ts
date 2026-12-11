// The text half of the leak test: scans every file it's given for things that must never be published, in the forms a
// renderer or encoder could turn them into (JSON escapes, URL encoding, HTML or XML entities, a change of case; node
// IDs, owners' and private repos', are matched as written). Each kind of decoding is repeated up to four rounds
// (double encoding and more), but kinds aren't mixed, and binary or base64 outputs aren't read. A violation names the
// rule, the file and the line, never the text that matched, so reporting it can't leak it.
//
// A name a card cut to fit is caught too: the first 4 or more characters of a private repo's name (owner/name, and its
// short name unless it's a published word) or an unnamed owner's login, followed by "…". A shown name cut to the same
// letters fails the test as well, which is safe; a cut shorter than 4 characters isn't counted. "…" may be written as
// the character, an entity or three dots, but must follow the letters in the same text: a renderer that put it in its
// own element would get past this.
//
// Private repos' numeric IDs are matched as whole numbers. A count that happens to equal one fails the test too, which
// is safe: such IDs are large, so it's rare. Not covered here: owners' numeric IDs, which aren't collected; logs and
// the run's log, where packages/action/src/mask.ts masks private names instead; sources will need to mask what they
// learn while collecting.

import { shortName } from "./collected.ts";

export type TextRule =
  | "private-repo-name"
  | "private-repo-id"
  | "unnamed-owner"
  | "cut-name"
  | "email"
  | "forbidden-term";

export interface TextViolation {
  readonly rule: TextRule;
  readonly path: string;
  readonly line: number;
}

export interface LeakTerms {
  /** owner/name of every private repo the user hasn't named, anonymous-row repos included. */
  readonly privateRepoNames: readonly string[];
  /** Node IDs of private repos the user hasn't opted in and the config doesn't list. */
  readonly privateRepoNodeIds: readonly string[];
  /** Numeric IDs of the same repos, matched as whole numbers. */
  readonly privateRepoDatabaseIds: readonly number[];
  /** Owners the user hasn't named: their logins and node IDs. */
  readonly unnamedOwners: readonly { readonly login: string; readonly nodeId?: string }[];
  /** The user's own addresses, other than their GitHub noreply address. */
  readonly emails: readonly string[];
  /** Any other exact text that must not appear, such as a secret named after an owner. */
  readonly forbidden?: readonly string[];
  /**
   * Words the output may contain without leaking anything, such as shown repos' short names, source labels (s1 to
   * s99; never group labels, which are free text the user writes), the time zone, every collected language name that's on GitHub Linguist's list, "Other", the anonymous label's
   * words, and the data file's own fixed values. A private repo whose short name is one of these is still checked by
   * its full owner/name, but not by its short name, which would otherwise match the word.
   */
  readonly publishedWords: readonly string[];
  /**
   * The data file's path and field names, such as "commits" or "docs" (a commit type). A private repo whose short name
   * is one of these is matched by its short name everywhere except as a JSON key ("docs": 2) in that one file, where
   * every key is a schema field; so a repo named docs still fails the test anywhere else, keys in other files included.
   */
  readonly dataFileKeys?: { readonly path: string; readonly keys: readonly string[] };
}

export interface OutputFile {
  readonly path: string;
  readonly text: string;
}

interface Check {
  readonly rule: TextRule;
  /** Run on the lowercased reading, or on the reading as it is (node IDs are case-sensitive). */
  readonly caseSensitive: boolean;
  readonly pattern: RegExp;
}

// Characters that continue a name. A "." doesn't: it ends a sentence or starts a file extension ("alpha.svg",
// "alpha.git"), so a name followed by "." is still found. A different repo named "alpha.v2" would then also match
// "alpha", which fails safe.
const WORD = "a-z0-9_-";

export function scanText(files: readonly OutputFile[], terms: LeakTerms): TextViolation[] {
  const checks = buildChecks(terms, false);
  const dataFileChecks = terms.dataFileKeys === undefined ? checks : buildChecks(terms, true);
  const violations: TextViolation[] = [];
  for (const file of files) {
    const variants = readings(file.text).map((original) => ({ original, lower: original.toLowerCase() }));
    for (const check of file.path === terms.dataFileKeys?.path ? dataFileChecks : checks) {
      for (const { original, lower } of variants) {
        const text = check.caseSensitive ? original : lower;
        const at = text.search(check.pattern);
        if (at >= 0) {
          violations.push({ rule: check.rule, path: file.path, line: lineOf(text, at) });
          break;
        }
      }
    }
  }
  return violations;
}

/** One pattern per rule, so each reading of each file is scanned a handful of times however many terms there are. */
function buildChecks(terms: LeakTerms, inDataFile: boolean): Check[] {
  const published = new Set(terms.publishedWords.map((w) => w.toLowerCase()));
  const keys = new Set(inDataFile ? (terms.dataFileKeys?.keys ?? []).map((w) => w.toLowerCase()) : []);
  const repoWords: string[] = [];
  const keyWords: string[] = [];
  for (const full of terms.privateRepoNames) {
    const short = shortName(full).toLowerCase();
    repoWords.push(full);
    if (published.has(short)) continue;
    (keys.has(short) ? keyWords : repoWords).push(short);
  }
  const checks: Check[] = [];
  const notAsKey = notAsJsonKey(keyWords);
  if (notAsKey !== undefined) checks.push({ rule: "private-repo-name", caseSensitive: false, pattern: notAsKey });
  const add = (rule: TextRule, words: readonly string[], wholeWord: boolean, caseSensitive = false) => {
    const pattern = alternation(words, wholeWord, caseSensitive);
    if (pattern !== undefined) checks.push({ rule, caseSensitive, pattern });
  };
  add("private-repo-name", repoWords, true);
  add("private-repo-id", terms.privateRepoNodeIds, false, true);
  const numbers = terms.privateRepoDatabaseIds.map(String);
  if (numbers.length > 0) {
    checks.push({
      rule: "private-repo-id",
      caseSensitive: true,
      pattern: new RegExp(`(?<![0-9])(?:${[...new Set(numbers)].join("|")})(?![0-9])`),
    });
  }
  add(
    "unnamed-owner",
    terms.unnamedOwners.map((o) => o.login),
    true,
  );
  add(
    "unnamed-owner",
    terms.unnamedOwners.flatMap((o) => (o.nodeId === undefined ? [] : [o.nodeId])),
    false,
    true,
  );
  const cut = cutPrefixes([...repoWords, ...keyWords, ...terms.unnamedOwners.map((o) => o.login)]);
  if (cut !== undefined) checks.push({ rule: "cut-name", caseSensitive: false, pattern: cut });
  add("email", terms.emails, false);
  add("forbidden-term", terms.forbidden ?? [], false);
  return checks;
}

/** `text` as a pattern that matches it as written. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** The fewest characters of a cut name that count as showing it. */
const CUT_PREFIX_MIN = 4;

/**
 * A pattern matching the start of any of `words`, at least CUT_PREFIX_MIN characters and shorter than the word, followed
 * by "…" or "..." (spaces between allowed), at the start of a word. Each word is one nested group, `alph(?:a(?:-(?:x)?)?)?`, so
 * a long name doesn't become a long list of prefixes.
 */
function cutPrefixes(words: readonly string[]): RegExp | undefined {
  const bodies = [...new Set(words.map((w) => w.toLowerCase()))].flatMap((word) => {
    const chars = Array.from(word);
    if (chars.length <= CUT_PREFIX_MIN) return [];
    const rest = chars.slice(CUT_PREFIX_MIN, -1);
    const tail = rest.reduceRight((inner, c) => `(?:${escapeRegExp(c)}${inner})?`, "");
    return [chars.slice(0, CUT_PREFIX_MIN).map(escapeRegExp).join("") + tail];
  });
  if (bodies.length === 0) return undefined;
  return new RegExp(`(?<![${WORD}])(?:${bodies.join("|")})\\s*(?:\u2026|\\.{3})`, "u");
}

/** A pattern matching any of `words`, as whole words (not part of a longer name) when `wholeWord`. */
function alternation(words: readonly string[], wholeWord: boolean, caseSensitive: boolean): RegExp | undefined {
  const unique = [...new Set(words.filter((w) => w !== "").map((w) => (caseSensitive ? w : w.toLowerCase())))];
  if (unique.length === 0) return undefined;
  const body = unique
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  return wholeWord ? new RegExp(`(?<![${WORD}])(?:${body})(?![${WORD}])`) : new RegExp(`(?:${body})`);
}

/** A pattern matching any of `words` as a whole word, except where it's a JSON key: in quotes followed by a colon. */
function notAsJsonKey(words: readonly string[]): RegExp | undefined {
  const any = alternation(words, false, false);
  if (any === undefined) return undefined;
  const body = any.source;
  return new RegExp(`(?<!["${WORD}])${body}(?![${WORD}])|(?<=")${body}(?![${WORD}])(?!"\\s*:)`);
}

/** The file as written, and as each kind of decoding shows it, each repeated up to four rounds (see `repeated`). */
function readings(text: string): string[] {
  return [...new Set([text, ...[jsonUnescaped, urlDecoded, entitiesDecoded].map((decode) => repeated(decode, text))])];
}

/** Decodes again and again (double-encoded text, entities in entities), up to a fixed number of rounds. */
function repeated(decode: (text: string) => string, text: string): string {
  let current = text;
  for (let round = 0; round < 4; round++) {
    const next = decode(current);
    if (next === current) break;
    current = next;
  }
  return current;
}

function jsonUnescaped(text: string): string {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\([/\\"])/g, "$1");
}

/** Decodes runs of %XX escapes; a run with a bad byte still decodes every part around it that's valid UTF-8. */
function urlDecoded(text: string): string {
  return text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return decodePartly(run);
    }
  });
}

function decodePartly(run: string): string {
  const bytes = run.match(/%[0-9a-fA-F]{2}/g) ?? [];
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    let decoded: string | undefined;
    let used = 1;
    // A UTF-8 character is 1 to 4 bytes: try the longest that decodes.
    for (let n = Math.min(4, bytes.length - i); n >= 1 && decoded === undefined; n--) {
      try {
        decoded = decodeURIComponent(bytes.slice(i, i + n).join(""));
        used = n;
      } catch {
        // not a valid character of this length
      }
    }
    out += decoded ?? bytes[i];
    i += used;
  }
  return out;
}

function entitiesDecoded(text: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    sol: "/",
    period: ".",
    hellip: "\u2026",
    mldr: "\u2026",
  };
  return text.replace(/&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body: string) => {
    if (!body.startsWith("#")) return named[body] ?? whole;
    const code = /^#[xX]/.test(body) ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    // Out of Unicode's range: not a character, so leave it as written.
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}
