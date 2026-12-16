// The rows Review and save lays tallied.yml's diff out in (settings-diff.ts). Each removed line is paired with the
// added line in its place, and the pair compared word by word, so only the words that changed are marked. The same
// rows lay out in one column, with both line numbers, or side by side, the file as opened on the left.
import { type DiffLine, lcsSteps } from "./settings-diff.ts";

/** A run of a line's text, marked when it's what changed between a removed line and the added line in its place. */
export interface Segment {
  readonly text: string;
  readonly changed: boolean;
}

/** Above this many tokens on a side, a pair isn't compared word by word: its lines show whole. */
const MAX_TOKENS = 400;

/** Words (letters and digits in any script, and _), runs of spaces, and single other characters. */
const tokensOf = (text: string) => text.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu) ?? [];

/** Adjacent tokens with the same mark, joined. */
function joined(tokens: readonly Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const token of tokens) {
    const last = out.at(-1);
    if (last !== undefined && last.changed === token.changed)
      out[out.length - 1] = { ...last, text: last.text + token.text };
    else out.push(token);
  }
  return out;
}

const whole = (text: string): Segment[] => [{ text, changed: false }];

/**
 * A removed line and the added line in its place, compared word by word: each side's text as segments, the words only
 * it has marked changed. Lines too long to compare, or with only spaces in common, show whole and unmarked.
 */
export function wordDiff(before: string, after: string): { readonly before: Segment[]; readonly after: Segment[] } {
  const a = tokensOf(before);
  const b = tokensOf(after);
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) return { before: whole(before), after: whole(after) };
  let shared = 0;
  const outA: Segment[] = [];
  const outB: Segment[] = [];
  let i = 0;
  let j = 0;
  for (const step of lcsSteps(a, b)) {
    if (step === "same") {
      if (!/^\s+$/.test(a[i] ?? "")) shared++;
      outA.push({ text: a[i++] ?? "", changed: false });
      outB.push({ text: b[j++] ?? "", changed: false });
    } else if (step === "removed") outA.push({ text: a[i++] ?? "", changed: true });
    else outB.push({ text: b[j++] ?? "", changed: true });
  }
  // Only spaces in common isn't a likeness worth marking word by word.
  return shared === 0 ? { before: whole(before), after: whole(after) } : { before: joined(outA), after: joined(outB) };
}

/** One side of a row: a line's kind, its number in its own file, and its text as segments. */
export interface Cell {
  readonly kind: DiffLine["kind"];
  readonly number: number;
  readonly segments: readonly Segment[];
}

/** A row of the diff in one column: a line, with its number in each file it's in. */
export interface UnifiedRow {
  readonly kind: DiffLine["kind"];
  readonly before: number | undefined;
  readonly after: number | undefined;
  readonly segments: readonly Segment[];
}

/** A row of the diff side by side: the file as opened on the left, the draft on the right; either may be empty. */
export interface SplitRow {
  readonly before: Cell | undefined;
  readonly after: Cell | undefined;
}

type Removed = Extract<DiffLine, { kind: "removed" }>;
type Added = Extract<DiffLine, { kind: "added" }>;
type Block =
  | { readonly kind: "same"; readonly line: Extract<DiffLine, { kind: "same" }> }
  | { readonly kind: "change"; readonly removed: readonly Removed[]; readonly added: readonly Added[] };

/** Lines grouped into kept lines and changes: each run of removed lines with the added lines straight after it. */
function blocks(lines: readonly DiffLine[]): Block[] {
  const out: Block[] = [];
  let removed: Removed[] = [];
  let added: Added[] = [];
  const flush = () => {
    if (removed.length > 0 || added.length > 0) out.push({ kind: "change", removed, added });
    removed = [];
    added = [];
  };
  for (const line of lines) {
    if (line.kind === "same") {
      flush();
      out.push({ kind: "same", line });
    } else if (line.kind === "removed") {
      // Removed lines after added ones start a new change: a change reads old then new.
      if (added.length > 0) flush();
      removed.push(line);
    } else added.push(line);
  }
  flush();
  return out;
}

/** A change's lines as pairs: the k-th removed line beside the k-th added one, word by word when both exist. */
function pairs(block: Extract<Block, { kind: "change" }>) {
  return Array.from({ length: Math.max(block.removed.length, block.added.length) }, (_, k) => {
    const removed = block.removed[k];
    const added = block.added[k];
    const words =
      removed !== undefined && added !== undefined
        ? wordDiff(removed.text, added.text)
        : { before: whole(removed?.text ?? ""), after: whole(added?.text ?? "") };
    return {
      removed:
        removed === undefined
          ? undefined
          : { kind: "removed" as const, number: removed.before, segments: words.before },
      added: added === undefined ? undefined : { kind: "added" as const, number: added.after, segments: words.after },
    };
  });
}

/** A run's rows in one column: kept lines, then each change's removed lines before its added ones. */
export function unifiedRows(lines: readonly DiffLine[]): UnifiedRow[] {
  return blocks(lines).flatMap((block): UnifiedRow[] => {
    if (block.kind === "same") {
      const { before, after, text } = block.line;
      return [{ kind: "same", before, after, segments: whole(text) }];
    }
    const paired = pairs(block);
    return [
      ...paired.flatMap(({ removed }) =>
        removed === undefined
          ? []
          : [{ kind: removed.kind, before: removed.number, after: undefined, segments: removed.segments }],
      ),
      ...paired.flatMap(({ added }) =>
        added === undefined
          ? []
          : [{ kind: added.kind, before: undefined, after: added.number, segments: added.segments }],
      ),
    ];
  });
}

/** A run's rows side by side: kept lines on both sides, and each change's removed and added lines paired across. */
export function splitRows(lines: readonly DiffLine[]): SplitRow[] {
  return blocks(lines).flatMap((block): SplitRow[] => {
    if (block.kind === "same") {
      const segments = whole(block.line.text);
      return [
        {
          before: { kind: "same", number: block.line.before, segments },
          after: { kind: "same", number: block.line.after, segments },
        },
      ];
    }
    return pairs(block).map(({ removed, added }) => ({ before: removed, after: added }));
  });
}
