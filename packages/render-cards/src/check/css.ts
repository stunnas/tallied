// Reads CSS the way a browser does (CSS Syntax Level 3), so the card check judges what a browser would see: escapes
// are decoded before any name is compared, and `url(` is found however it's spelled (`u\72l(` is still a URL). Where
// a browser would recover from bad input, this reader refuses instead: comments, `<!--` and `-->`, strings or URLs
// that break or don't end, a backslash before a line break outside a string, brackets that don't match, and brackets
// nested deeper than MAX_DEPTH.

import { MAX_DEPTH } from "./allow.ts";
import { CardSyntaxError } from "./violations.ts";

export type CssToken =
  | { readonly type: "ident" | "function" | "at-keyword" | "string" | "url" | "delim"; readonly value: string }
  | { readonly type: "hash"; readonly value: string; readonly isId: boolean }
  | { readonly type: "number" | "percentage"; readonly value: number }
  | { readonly type: "dimension"; readonly value: number; readonly unit: string }
  | { readonly type: "whitespace" | "colon" | "semicolon" | "comma" | "(" | ")" | "[" | "]" | "{" | "}" };

/** A token, or a bracketed block or function call with its contents. */
export type CssComponent =
  | Exclude<CssToken, { type: "function" | "(" | ")" | "[" | "]" | "{" | "}" }>
  | { readonly type: "block"; readonly open: "(" | "[" | "{"; readonly items: readonly CssComponent[] }
  | { readonly type: "call"; readonly name: string; readonly items: readonly CssComponent[] };

/** Tokenizes and groups CSS text. `line` is where the text starts in the card, for error reports. */
export function parseCss(text: string, line: number): CssComponent[] {
  return group(tokenize(text, line), line);
}

/** CSS's number grammar: digits after a decimal point, and an optional exponent. The card check reuses it. */
export const NUMBER_PATTERN = "[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
const NUMBER = new RegExp(NUMBER_PATTERN, "y");

export function tokenize(input: string, line: number): CssToken[] {
  const s = input.replace(/\r\n|[\r\f]/g, "\n").replace(/\0/g, "�");
  const fail = (rule: "css-syntax" | "css-comment"): never => {
    throw new CardSyntaxError(rule, line);
  };
  const tokens: CssToken[] = [];
  let i = 0;

  const at = (k: number) => s.charAt(k);
  const isNameStart = (c: string) => /[A-Za-z_]/.test(c) || (c !== "" && c.charCodeAt(0) >= 0x80);
  const isName = (c: string) => isNameStart(c) || /[0-9-]/.test(c);
  const validEscape = (k: number) => at(k) === "\\" && k + 1 < s.length && at(k + 1) !== "\n";
  const startsIdent = (k: number) => {
    const c = at(k);
    if (c === "-") return isNameStart(at(k + 1)) || at(k + 1) === "-" || validEscape(k + 1);
    return isNameStart(c) || validEscape(k);
  };

  const readEscape = (): string => {
    // `i` is just past the backslash.
    const hex = /^[0-9a-fA-F]{1,6}/.exec(s.slice(i, i + 6));
    if (hex !== null) {
      i += hex[0].length;
      if (/[ \t\n]/.test(at(i))) i++;
      const code = Number.parseInt(hex[0], 16);
      return code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff ? "�" : String.fromCodePoint(code);
    }
    if (i >= s.length) return "�";
    const c = String.fromCodePoint(s.codePointAt(i) ?? 0xfffd);
    i += c.length;
    return c;
  };

  const name = (): string => {
    let out = "";
    for (;;) {
      if (isName(at(i))) {
        out += at(i);
        i++;
      } else if (validEscape(i)) {
        i++;
        out += readEscape();
      } else return out;
    }
  };

  const str = (quote: string): string => {
    let out = "";
    for (;;) {
      if (i >= s.length) fail("css-syntax");
      const c = at(i);
      if (c === quote) {
        i++;
        return out;
      }
      if (c === "\n") fail("css-syntax");
      if (c === "\\") {
        i++;
        if (at(i) === "\n") i++;
        else out += readEscape();
      } else {
        out += c;
        i++;
      }
    }
  };

  const url = (): string => {
    // `i` is just past `url(` and any whitespace.
    let out = "";
    for (;;) {
      const c = at(i);
      if (i >= s.length) fail("css-syntax");
      if (c === ")") {
        i++;
        return out;
      }
      if (/[ \t\n]/.test(c)) {
        while (/[ \t\n]/.test(at(i))) i++;
        if (at(i) !== ")") fail("css-syntax");
        continue;
      }
      if (c === '"' || c === "'" || c === "(" || isNonPrintable(c)) fail("css-syntax");
      if (c === "\\") {
        if (!validEscape(i)) fail("css-syntax");
        i++;
        out += readEscape();
      } else {
        out += c;
        i++;
      }
    }
  };

  const numeric = () => {
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(s);
    if (m === null) return fail("css-syntax");
    i += m[0].length;
    const value = Number(m[0]);
    if (startsIdent(i)) tokens.push({ type: "dimension", value, unit: name() });
    else if (at(i) === "%") {
      i++;
      tokens.push({ type: "percentage", value });
    } else tokens.push({ type: "number", value });
  };

  const startsNumber = (k: number) => {
    const c = at(k);
    if (/[0-9]/.test(c)) return true;
    if (c === ".") return /[0-9]/.test(at(k + 1));
    if (c === "+" || c === "-") return /[0-9]/.test(at(k + 1)) || (at(k + 1) === "." && /[0-9]/.test(at(k + 2)));
    return false;
  };

  const identLike = () => {
    const value = name();
    if (at(i) !== "(") {
      tokens.push({ type: "ident", value });
      return;
    }
    i++;
    if (value.toLowerCase() === "url") {
      let k = i;
      while (/[ \t\n]/.test(at(k))) k++;
      if (at(k) !== '"' && at(k) !== "'") {
        i = k;
        tokens.push({ type: "url", value: url() });
        return;
      }
    }
    tokens.push({ type: "function", value });
  };

  type Single = "colon" | "semicolon" | "comma" | "(" | ")" | "[" | "]" | "{" | "}";
  const singles: Record<string, Single> = {
    ":": "colon",
    ";": "semicolon",
    ",": "comma",
    "(": "(",
    ")": ")",
    "[": "[",
    "]": "]",
    "{": "{",
    "}": "}",
  };

  while (i < s.length) {
    const c = at(i);
    if (/[ \t\n]/.test(c)) {
      while (/[ \t\n]/.test(at(i))) i++;
      tokens.push({ type: "whitespace" });
    } else if (c === "/" && at(i + 1) === "*") fail("css-comment");
    else if (s.startsWith("<!--", i) || s.startsWith("-->", i)) fail("css-comment");
    else if (c === '"' || c === "'") {
      i++;
      tokens.push({ type: "string", value: str(c) });
    } else if (c === "#" && (isName(at(i + 1)) || validEscape(i + 1))) {
      i++;
      const isId = startsIdent(i);
      tokens.push({ type: "hash", value: name(), isId });
    } else if (startsNumber(i)) numeric();
    else if (startsIdent(i)) identLike();
    else if (c === "@" && startsIdent(i + 1)) {
      i++;
      tokens.push({ type: "at-keyword", value: name() });
    } else if (c === "\\") fail("css-syntax");
    else {
      const single = singles[c];
      const char = String.fromCodePoint(s.codePointAt(i) ?? 0xfffd);
      i += char.length;
      tokens.push(single === undefined ? { type: "delim", value: char } : { type: single });
    }
  }
  return tokens;
}

const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

function group(tokens: readonly CssToken[], line: number): CssComponent[] {
  let i = 0;
  const fail = (rule: "css-syntax" | "nesting" = "css-syntax"): never => {
    throw new CardSyntaxError(rule, line);
  };
  const until = (close: string | undefined, depth: number): CssComponent[] => {
    if (depth > MAX_DEPTH) fail("nesting");
    const items: CssComponent[] = [];
    for (;;) {
      const t = tokens[i++];
      if (t === undefined) return close === undefined ? items : fail();
      if (t.type === ")" || t.type === "]" || t.type === "}") {
        if (t.type !== close) fail();
        return items;
      }
      if (t.type === "(" || t.type === "[" || t.type === "{") {
        items.push({ type: "block", open: t.type, items: until(CLOSE[t.type], depth + 1) });
      } else if (t.type === "function") {
        items.push({ type: "call", name: t.value, items: until(")", depth + 1) });
      } else items.push(t);
    }
  };
  return until(undefined, 0);
}

/** CSS's non-printable code points, which end a URL as a bad one. */
function isNonPrintable(c: string): boolean {
  const code = c.charCodeAt(0);
  return code <= 0x08 || code === 0x0b || (code >= 0x0e && code <= 0x1f) || code === 0x7f;
}
