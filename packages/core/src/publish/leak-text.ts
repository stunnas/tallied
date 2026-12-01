// The text half of the leak test: scans every output file for things that must never be published, in the forms a
// renderer or encoder could turn them into (JSON escapes, URL encoding, HTML or XML entities, a change of case). A
// violation names the rule, the file and the line, never the text that matched, so reporting it can't leak it.
//
// Not covered here: numeric owner IDs. In the data file a number can only sit in a count field (the schema allows
// nothing else), where it can't be told from a real count; logs are covered by masking at the source instead.

export type TextRule = "private-repo-name" | "unnamed-owner" | "email" | "forbidden-term";

export interface TextViolation {
  readonly rule: TextRule;
  readonly path: string;
  readonly line: number;
}

export interface LeakTerms {
  /** owner/name of every private repo the user hasn't named, anonymous-row repos included. */
  readonly privateRepoNames: readonly string[];
  /** Source owners the user hasn't named: their logins and node IDs. */
  readonly unnamedOwners: readonly { readonly login: string; readonly nodeId?: string }[];
  /** The user's own addresses, other than their GitHub noreply address. */
  readonly emails: readonly string[];
  /** Any other exact text that must not appear, such as a secret named after an owner. */
  readonly forbidden?: readonly string[];
  /**
   * Words published on purpose (shown repos' short names, group labels, language names). A private repo whose short
   * name is one of these is still checked by its full owner/name, but not by its short name, which would otherwise
   * match the published word.
   */
  readonly publishedWords: readonly string[];
}

export interface OutputFile {
  readonly path: string;
  readonly text: string;
}

const WORD = "a-z0-9._-";

export function scanText(files: readonly OutputFile[], terms: LeakTerms): TextViolation[] {
  const published = new Set(terms.publishedWords.map((w) => w.toLowerCase()));
  const checks: { rule: TextRule; test: (lower: string, original: string) => number }[] = [];

  for (const full of terms.privateRepoNames) {
    checks.push({ rule: "private-repo-name", test: tokenFinder(full) });
    const short = full.split("/").at(-1) ?? full;
    if (!published.has(short.toLowerCase())) checks.push({ rule: "private-repo-name", test: tokenFinder(short) });
  }
  for (const owner of terms.unnamedOwners) {
    checks.push({ rule: "unnamed-owner", test: tokenFinder(owner.login) });
    const id = owner.nodeId;
    if (id !== undefined) checks.push({ rule: "unnamed-owner", test: (_, original) => original.indexOf(id) });
  }
  for (const email of terms.emails) {
    const lower = email.toLowerCase();
    checks.push({ rule: "email", test: (text) => text.indexOf(lower) });
  }
  for (const term of terms.forbidden ?? []) {
    const lower = term.toLowerCase();
    checks.push({ rule: "forbidden-term", test: (text) => text.indexOf(lower) });
  }

  const violations: TextViolation[] = [];
  for (const file of files) {
    const variants = readings(file.text);
    for (const check of checks) {
      for (const original of variants) {
        const at = check.test(original.toLowerCase(), original);
        if (at >= 0) {
          violations.push({ rule: check.rule, path: file.path, line: lineOf(original, at) });
          break;
        }
      }
    }
  }
  return violations;
}

/** Finds `term` as a whole word: not part of a longer name made of letters, digits, ".", "_" or "-". */
function tokenFinder(term: string): (lower: string) => number {
  const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const pattern = new RegExp(`(?<![${WORD}])${escaped}(?![${WORD}])`);
  return (lower) => lower.search(pattern);
}

/** The file as written, and as each kind of decoding would show it. */
function readings(text: string): string[] {
  return [...new Set([text, jsonUnescaped(text), urlDecoded(text), entitiesDecoded(text)])];
}

function jsonUnescaped(text: string): string {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\([/\\"])/g, "$1");
}

function urlDecoded(text: string): string {
  return text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

function entitiesDecoded(text: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body: string) => {
    if (body.startsWith("#x")) return String.fromCodePoint(Number.parseInt(body.slice(2), 16));
    if (body.startsWith("#")) return String.fromCodePoint(Number.parseInt(body.slice(1), 10));
    return named[body] ?? whole;
  });
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}
