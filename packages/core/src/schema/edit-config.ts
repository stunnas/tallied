// Changes tallied.yml's text the way a person would: the fields edited change, and the rest keeps its comments, key
// order, quoting, flow lists, line endings and indentation (the file's own indent, and lists under a key indented or
// not, as the file writes them), so an edit shows up as just that edit. A file with no edits, if it parses, comes back
// exactly as it went in.
// The dashboard's Settings draft edits through this. It checks only that each edit has a place in the text: whether
// the result is a valid config, within readConfig's size and alias limits, is readConfig's job, so every caller reads
// the result with readConfig before using it.
import { isCollection, isMap, isNode, isSeq, parseDocument, type ToStringOptions } from "yaml";
import { CONFIG_YAML } from "./config-yaml.ts";

/** A key in tallied.yml: a map's key, or a list's index. */
export type ConfigKey = string | number;

/**
 * One change: the value at `path` set to `value` (any JSON value), or, with `value` undefined, removed. A list item is
 * set by its index, or added at the list's end by an index one past its last. A removal that leaves a map or list
 * empty removes that too, up to the top, so no `private: {}` is left behind. Removing a map key that isn't there
 * changes nothing; a list index past the end, or a path through a plain value, is refused, as editConfig says.
 */
export interface ConfigEdit {
  readonly path: readonly ConfigKey[];
  readonly value?: unknown;
}

/**
 * The text with every edit made, in order, or undefined when an edit has no safe place: the text isn't YAML that
 * readConfig would parse or isn't a map at the top; an edit has no path; a path runs through a plain value (such as
 * `cards.preset.x` where `cards.preset` is a string); or a key doesn't fit where it goes (a name in a list, a number
 * in a map, or a list index past the list's end).
 */
export function editConfig(text: string, edits: readonly ConfigEdit[]): string | undefined {
  const document = parseDocument(text, CONFIG_YAML);
  if (document.errors.length > 0 || document.warnings.length > 0) return undefined;
  if (document.contents !== null && !isMap(document.contents)) return undefined;
  if (edits.length === 0) return text;
  for (const edit of edits) {
    const adding = edit.value !== undefined;
    if (edit.path.length === 0 || !fits(document.contents, edit.path, adding)) return undefined;
    if (!adding) {
      if (!document.hasIn(edit.path)) continue;
      document.deleteIn(edit.path);
      // Empty parents go too, from the nearest up.
      for (let depth = edit.path.length - 1; depth > 0; depth -= 1) {
        const parent = document.getIn(edit.path.slice(0, depth), true);
        if (!isCollection(parent) || parent.items.length > 0) break;
        document.deleteIn(edit.path.slice(0, depth));
      }
      continue;
    }
    const node = document.createNode(edit.value);
    // A comment on the value replaced stays with its replacement, as `preset: ember # warm` keeps `# warm`.
    const old = document.getIn(edit.path, true);
    if (isNode(old)) {
      if (old.comment != null) node.comment = old.comment;
      if (old.commentBefore != null) node.commentBefore = old.commentBefore;
      if (old.spaceBefore === true) node.spaceBefore = true;
    }
    document.setIn(edit.path, node);
  }
  const written = document.toString(writtenLike(text));
  // The library writes \n; a file written with \r\n line endings keeps them.
  return text.includes("\r\n") ? written.replace(/\r?\n/g, "\r\n") : written;
}

/**
 * Whether every key on the path fits where it goes: a whole number in a list, within it (or just past its end, for
 * the last key of an edit that adds), and a name in a map. A part that isn't there yet is made as a map or a list
 * by the key that goes in it, and a new list's only place is its first, 0.
 */
function fits(contents: unknown, path: readonly ConfigKey[], adding: boolean): boolean {
  let node = contents;
  for (const [i, key] of path.entries()) {
    // Not there yet: what's made for the rest of the path starts empty, so a list's only place is its first.
    if (node === null || node === undefined) return path.slice(i).every((k) => typeof k === "string" || k === 0);
    if (isSeq(node)) {
      const last = i === path.length - 1 && adding ? node.items.length : node.items.length - 1;
      if (typeof key !== "number" || !Number.isInteger(key) || key < 0 || key > last) return false;
    } else if (isMap(node)) {
      if (typeof key !== "string") return false;
    } else return false;
    node = node.get(key, true);
  }
  return true;
}

/**
 * How to write the edited text so the lines an edit doesn't touch come out as they went in: flow lists without
 * padding inside their brackets (`[a, b]`), no line folded, the file's own indent (its first indented line's), and a
 * list under a key indented or flush with it, as the file's first such list is.
 */
function writtenLike(text: string): ToStringOptions {
  const lines = text.split("\n").filter((line) => line.trim() !== "" && !line.trimStart().startsWith("#"));
  const first = lines.map((line) => /^( +)\S/.exec(line)?.[1]?.length).find((n) => n !== undefined);
  let indentSeq = true;
  for (const [i, line] of lines.entries()) {
    const key = /^( *)[^\s#-][^#]*:\s*$/.exec(line);
    const item = key === null ? null : /^( *)- /.exec(lines[i + 1] ?? "");
    if (key === null || item === null) continue;
    indentSeq = (item[1]?.length ?? 0) > (key[1]?.length ?? 0);
    break;
  }
  return {
    flowCollectionPadding: false,
    lineWidth: 0,
    indent: first !== undefined && first >= 2 && first <= 8 ? first : 2,
    indentSeq,
  };
}

/** The value at `path` in tallied.yml's text, as plain data, or undefined where the text has none or doesn't parse. */
export function valueAt(text: string, path: readonly ConfigKey[]): unknown {
  const document = parseDocument(text, CONFIG_YAML);
  if (document.errors.length > 0 || document.warnings.length > 0 || !isMap(document.contents)) return undefined;
  const node = document.getIn(path, true);
  return isCollection(node) ? node.toJSON() : document.getIn(path);
}
