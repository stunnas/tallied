// What Save shows before it saves: tallied.yml's lines as opened against the draft's, as runs of lines kept, removed
// and added, with a few kept lines around each change and the rest folded away (or none folded, for the whole file).
// Lines are compared whole, so a changed line shows as one removed and one added; each removed line is then paired
// with the added line in its place, and the pair compared word by word, so only the words that changed are marked.
// The same rows lay out in one column or side by side.

/** A line of the diff: kept, removed from the file as opened, or added by the draft. */
export interface DiffLine {
  readonly kind: "same" | "removed" | "added";
  readonly text: string;
  /** Its line number in the file as opened (kept, removed) or in the draft (added). */
  readonly line: number;
  /** Its line number in the file as opened, for a kept or removed line. */
  readonly before?: number;
  /** Its line number in the draft, for a kept or added line. */
  readonly after?: number;
}

/** A run of the diff to show: lines, or a count of kept lines folded away. */
export type DiffPart = { readonly lines: readonly DiffLine[] } | { readonly folded: number };

/** How many kept lines show around each change. */
const CONTEXT = 2;
/**
 * Above this many line pairs in the changed middle (the lines both texts share at the start and end are set aside
 * first), the middle isn't worked out line by line and shows as replaced.
 */
const MAX_CELLS = 4_000_000;

const linesOf = (text: string) => text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");

/** Every line of `before` and `after`, in order, each kept, removed or added (a longest-common-subsequence diff). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const all = { a: linesOf(before), b: linesOf(after) };
  // The lines both share at the start and the end, which an edit in Settings leaves alone: only the middle is compared.
  let start = 0;
  while (start < all.a.length && start < all.b.length && all.a[start] === all.b[start]) start++;
  let end = 0;
  while (
    end < all.a.length - start &&
    end < all.b.length - start &&
    all.a[all.a.length - 1 - end] === all.b[all.b.length - 1 - end]
  ) {
    end++;
  }
  const kept = (from: number, fromAfter: number, count: number) =>
    all.a.slice(from, from + count).map((text, i) => ({
      kind: "same" as const,
      text,
      line: from + i + 1,
      before: from + i + 1,
      after: fromAfter + i + 1,
    }));
  const middle = middleDiff(all.a.slice(start, all.a.length - end), all.b.slice(start, all.b.length - end), start);
  return [...kept(0, 0, start), ...middle, ...kept(all.a.length - end, all.b.length - end, end)];
}

/** The diff of the changed middle, whose first line is line `offset + 1` of each text. */
function middleDiff(a: readonly string[], b: readonly string[], offset: number): DiffLine[] {
  if (a.length * b.length > MAX_CELLS) {
    return [
      ...a.map((text, i) => ({ kind: "removed" as const, text, line: offset + i + 1, before: offset + i + 1 })),
      ...b.map((text, i) => ({ kind: "added" as const, text, line: offset + i + 1, after: offset + i + 1 })),
    ];
  }
  // lengths[i][j]: the longest common run of a[i..] and b[j..].
  const width = b.length + 1;
  const lengths = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i * width + j] =
        a[i] === b[j]
          ? (lengths[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(lengths[(i + 1) * width + j] ?? 0, lengths[i * width + j + 1] ?? 0);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] ?? "", line: offset + i + 1, before: offset + i + 1, after: offset + j + 1 });
      i++;
      j++;
    } else if (
      j < b.length &&
      (i === a.length || (lengths[i * width + j + 1] ?? 0) > (lengths[(i + 1) * width + j] ?? 0))
    ) {
      out.push({ kind: "added", text: b[j] ?? "", line: offset + j + 1, after: offset + j + 1 });
      j++;
    } else {
      // On a tie the removed line goes first, so a changed line reads old then new.
      out.push({ kind: "removed", text: a[i] ?? "", line: offset + i + 1, before: offset + i + 1 });
      i++;
    }
  }
  return out;
}

/**
 * The diff to show: changed lines with `context` kept lines around each, and the kept lines between folded away. With
 * `context` Infinity, the whole file, nothing folded.
 */
export function diffParts(lines: readonly DiffLine[], context = CONTEXT): DiffPart[] {
  const near = lines.map(
    (_, index) =>
      context === Number.POSITIVE_INFINITY ||
      lines.slice(Math.max(0, index - context), index + context + 1).some((line) => line.kind !== "same"),
  );
  const parts: DiffPart[] = [];
  let run: DiffLine[] = [];
  let folded = 0;
  lines.forEach((line, index) => {
    if (near[index]) {
      if (folded > 0) parts.push({ folded });
      folded = 0;
      run.push(line);
    } else {
      if (run.length > 0) parts.push({ lines: run });
      run = [];
      folded++;
    }
  });
  if (run.length > 0) parts.push({ lines: run });
  if (folded > 0) parts.push({ folded });
  return parts;
}

/** A run of a line's text, marked when it's what changed between a removed line and the added line in its place. */
export interface Segment {
  readonly text: string;
  readonly changed: boolean;
}

/** Above this many tokens on a side, a pair isn't compared word by word: its lines show whole. */
const MAX_TOKENS = 400;

/** Words, runs of spaces and single other characters: what a line is compared by. */
const tokensOf = (text: string) => text.match(/[A-Za-z0-9_]+|\s+|[^A-Za-z0-9_\s]/g) ?? [];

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

/**
 * A removed line and the added line in its place, compared word by word: each side's text as segments, the words only
 * it has marked changed. Lines too long to compare, or with nothing in common, show whole and unmarked.
 */
export function wordDiff(before: string, after: string): { readonly before: Segment[]; readonly after: Segment[] } {
  const whole = { before: [{ text: before, changed: false }], after: [{ text: after, changed: false }] };
  const a = tokensOf(before);
  const b = tokensOf(after);
  if (a.length > MAX_TOKENS || b.length > MAX_TOKENS) return whole;
  const width = b.length + 1;
  const lengths = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i * width + j] =
        a[i] === b[j]
          ? (lengths[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(lengths[(i + 1) * width + j] ?? 0, lengths[i * width + j + 1] ?? 0);
    }
  }
  // Only spaces in common isn't a likeness worth marking word by word.
  let shared = 0;
  const outA: Segment[] = [];
  const outB: Segment[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      if (!/^\s+$/.test(a[i] ?? "")) shared++;
      outA.push({ text: a[i] ?? "", changed: false });
      outB.push({ text: b[j] ?? "", changed: false });
      i++;
      j++;
    } else if (
      j < b.length &&
      (i === a.length || (lengths[i * width + j + 1] ?? 0) > (lengths[(i + 1) * width + j] ?? 0))
    ) {
      outB.push({ text: b[j] ?? "", changed: true });
      j++;
    } else {
      outA.push({ text: a[i] ?? "", changed: true });
      i++;
    }
  }
  return shared === 0 ? whole : { before: joined(outA), after: joined(outB) };
}

/** One side of a row: a line's number and its text as segments. */
export interface Cell {
  readonly kind: DiffLine["kind"];
  readonly number: number | undefined;
  readonly segments: readonly Segment[];
}

/** A row of the diff in one column: a line, with its numbers on both sides. */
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

type Block =
  | { readonly kind: "same"; readonly line: DiffLine }
  | { readonly kind: "change"; readonly removed: readonly DiffLine[]; readonly added: readonly DiffLine[] };

/** Lines grouped into kept lines and changes: each run of removed lines with the added lines straight after it. */
function blocks(lines: readonly DiffLine[]): Block[] {
  const out: Block[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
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
      if (added.length > 0) flush();
      removed.push(line);
    } else added.push(line);
  }
  flush();
  return out;
}

/** The segments of a change's k-th removed and added lines: word by word when both exist, else whole. */
function paired(removed: DiffLine | undefined, added: DiffLine | undefined) {
  if (removed !== undefined && added !== undefined) return wordDiff(removed.text, added.text);
  return {
    before: removed === undefined ? [] : [{ text: removed.text, changed: false }],
    after: added === undefined ? [] : [{ text: added.text, changed: false }],
  };
}

/** A run's rows in one column: kept lines, then each change's removed lines before its added ones. */
export function unifiedRows(lines: readonly DiffLine[]): UnifiedRow[] {
  return blocks(lines).flatMap((block): UnifiedRow[] => {
    if (block.kind === "same")
      return [
        {
          kind: "same",
          before: block.line.before,
          after: block.line.after,
          segments: [{ text: block.line.text, changed: false }],
        },
      ];
    const count = Math.max(block.removed.length, block.added.length);
    const pairs = Array.from({ length: count }, (_, k) => paired(block.removed[k], block.added[k]));
    return [
      ...block.removed.map((line, k) => ({
        kind: "removed" as const,
        before: line.before,
        after: undefined,
        segments: pairs[k]?.before ?? [],
      })),
      ...block.added.map((line, k) => ({
        kind: "added" as const,
        before: undefined,
        after: line.after,
        segments: pairs[k]?.after ?? [],
      })),
    ];
  });
}

/** A run's rows side by side: kept lines on both sides, and each change's removed and added lines paired across. */
export function splitRows(lines: readonly DiffLine[]): SplitRow[] {
  return blocks(lines).flatMap((block): SplitRow[] => {
    if (block.kind === "same") {
      const segments = [{ text: block.line.text, changed: false }];
      return [
        {
          before: { kind: "same", number: block.line.before, segments },
          after: { kind: "same", number: block.line.after, segments },
        },
      ];
    }
    const count = Math.max(block.removed.length, block.added.length);
    return Array.from({ length: count }, (_, k) => {
      const removed = block.removed[k];
      const added = block.added[k];
      const pair = paired(removed, added);
      return {
        before: removed === undefined ? undefined : { kind: "removed", number: removed.before, segments: pair.before },
        after: added === undefined ? undefined : { kind: "added", number: added.after, segments: pair.after },
      };
    });
  });
}
