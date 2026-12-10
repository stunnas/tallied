// What Save shows before it saves: tallied.yml's lines as opened against the draft's, as runs of lines kept, removed
// and added, with a few kept lines around each change and the rest folded away. Lines are compared whole, so a changed
// line shows as one removed and one added.

/** A line of the diff: kept, removed from the file as opened, or added by the draft. */
export interface DiffLine {
  readonly kind: "same" | "removed" | "added";
  readonly text: string;
  /** Its line number in the file as opened (kept, removed) or in the draft (added). */
  readonly line: number;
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
  const kept = (from: number, count: number) =>
    all.a.slice(from, from + count).map((text, i) => ({ kind: "same" as const, text, line: from + i + 1 }));
  const middle = middleDiff(all.a.slice(start, all.a.length - end), all.b.slice(start, all.b.length - end), start);
  return [...kept(0, start), ...middle, ...kept(all.a.length - end, end)];
}

/** The diff of the changed middle, whose first line is line `offset + 1` of each text. */
function middleDiff(a: readonly string[], b: readonly string[], offset: number): DiffLine[] {
  if (a.length * b.length > MAX_CELLS) {
    return [
      ...a.map((text, i) => ({ kind: "removed" as const, text, line: offset + i + 1 })),
      ...b.map((text, i) => ({ kind: "added" as const, text, line: offset + i + 1 })),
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
      out.push({ kind: "same", text: a[i] ?? "", line: offset + i + 1 });
      i++;
      j++;
    } else if (
      j < b.length &&
      (i === a.length || (lengths[i * width + j + 1] ?? 0) > (lengths[(i + 1) * width + j] ?? 0))
    ) {
      out.push({ kind: "added", text: b[j] ?? "", line: offset + j + 1 });
      j++;
    } else {
      // On a tie the removed line goes first, so a changed line reads old then new.
      out.push({ kind: "removed", text: a[i] ?? "", line: offset + i + 1 });
      i++;
    }
  }
  return out;
}

/** The diff to show: changed lines with CONTEXT kept lines around each, and the kept lines between folded away. */
export function diffParts(lines: readonly DiffLine[]): DiffPart[] {
  const near = lines.map((_, index) =>
    lines.slice(Math.max(0, index - CONTEXT), index + CONTEXT + 1).some((line) => line.kind !== "same"),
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
