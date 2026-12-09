// Changes tallied.yml's text the way a person would: the fields edited change, and everything else stays as written,
// comments, order, quoting and flow lists included, so a file opened and written back unchanged is the same text.
// The dashboard's Settings draft edits through this; whether the result is a valid config is readConfig's job.
import {
  type DocumentOptions,
  isCollection,
  isMap,
  isNode,
  type ParseOptions,
  parseDocument,
  type SchemaOptions,
  type ToStringOptions,
} from "yaml";

/** How tallied.yml is parsed, here and by readConfig: YAML 1.2's core schema, no custom tags, no repeated keys. */
export const CONFIG_YAML: ParseOptions & DocumentOptions & SchemaOptions = {
  version: "1.2",
  schema: "core",
  uniqueKeys: true,
  merge: false,
};

/**
 * How an edited tallied.yml is written: flow lists without padding inside their brackets (`[a, b]`), and no line
 * folded, so the lines an edit doesn't touch come out as they went in.
 */
const WRITTEN: ToStringOptions = { flowCollectionPadding: false, lineWidth: 0 };

/** A key in tallied.yml: a map's key, or a list's index. */
export type ConfigKey = string | number;

/**
 * One change: the value at `path` set to `value` (any JSON value), or, with `value` undefined, removed. A removal
 * that leaves a map or list empty removes that too, up to the top, so no `private: {}` is left behind; removing what
 * isn't there changes nothing.
 */
export interface ConfigEdit {
  readonly path: readonly ConfigKey[];
  readonly value?: unknown;
}

/**
 * The text with every edit made, in order, or undefined when there's no safe place to make one: the text isn't YAML
 * that readConfig would parse or isn't a map at the top, an edit has no path, or a path runs through a plain value
 * (such as `cards.preset` where the file has `cards: signal`).
 */
export function editConfig(text: string, edits: readonly ConfigEdit[]): string | undefined {
  const document = parseDocument(text, CONFIG_YAML);
  if (document.errors.length > 0 || document.warnings.length > 0) return undefined;
  if (document.contents !== null && !isMap(document.contents)) return undefined;
  for (const edit of edits) {
    if (edit.path.length === 0) return undefined;
    if (!throughCollections(document.contents, edit.path)) return undefined;
    if (edit.value === undefined) {
      if (!document.hasIn(edit.path)) continue;
      document.deleteIn(edit.path);
      // Empty parents go too, from the nearest up.
      for (let depth = edit.path.length - 1; depth > 0; depth -= 1) {
        const parent = document.getIn(edit.path.slice(0, depth), true);
        if (!isCollection(parent) || parent.items.length > 0) break;
        document.deleteIn(edit.path.slice(0, depth));
      }
    } else {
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
  }
  return document.toString(WRITTEN);
}

/** Whether every value the path passes through on its way, before its last key, is a map or list, or isn't there yet. */
function throughCollections(contents: unknown, path: readonly ConfigKey[]): boolean {
  let node = contents;
  for (const key of path.slice(0, -1)) {
    if (node === null || node === undefined) return true;
    if (!isCollection(node)) return false;
    node = node.get(key, true);
  }
  return node === null || node === undefined || isCollection(node);
}
