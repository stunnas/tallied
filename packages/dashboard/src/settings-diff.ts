// What Save shows before it saves: tallied.yml's lines as opened against the draft's, as runs of lines kept, removed
// and added, with a few kept lines around each change and the rest folded away (or none folded, for the whole file).
// Lines are compared whole, so a changed line shows as one removed and one added; settings-diff-rows.ts then pairs
// them and lays the rows out.

/** A line of the diff, with its number in each file it's in: kept, removed from the file as opened, or added. */
export type DiffLine =
  | { readonly kind: "same"; readonly text: string; readonly before: number; readonly after: number }
  | { readonly kind: "removed"; readonly text: string; readonly before: number }
  | { readonly kind: "added"; readonly text: string; readonly after: number };

/** A run of the diff to show: lines, or a count of kept lines folded away. */
export type DiffPart = { readonly lines: readonly DiffLine[] } | { readonly folded: number };

/** How many kept lines show around each change. */
const CONTEXT = 2;
/**
 * Above this many line pairs in the changed middle (the lines both texts share at the start and end are set aside
 * first), the middle isn't worked out line by line and shows as replaced.
 */
const MAX_CELLS = 4_000_000;

/** One step of a longest-common-subsequence diff: an item both share, or one only the first or second has. */
export type Step = "same" | "removed" | "added";

/**
 * The steps that turn `a` into `b` keeping the most items in common. On a tie the removed item goes first, so a
 * changed line or word reads old then new. The caller keeps `a.length * b.length` bounded.
 */
export function lcsSteps<T>(a: readonly T[], b: readonly T[]): Step[] {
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
  const steps: Step[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      steps.push("same");
      i++;
      j++;
    } else if (
      j < b.length &&
      (i === a.length || (lengths[i * width + j + 1] ?? 0) > (lengths[(i + 1) * width + j] ?? 0))
    ) {
      steps.push("added");
      j++;
    } else {
      steps.push("removed");
      i++;
    }
  }
  return steps;
}

const linesOf = (text: string) => text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");

/** Every line of `before` and `after`, in order, each kept, removed or added (a longest-common-subsequence diff). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = linesOf(before);
  const b = linesOf(after);
  // The lines both share at the start and the end, which an edit in Settings leaves alone: only the middle is compared.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const kept = (from: number, fromAfter: number, count: number): DiffLine[] =>
    a
      .slice(from, from + count)
      .map((text, k) => ({ kind: "same", text, before: from + k + 1, after: fromAfter + k + 1 }));
  const middleA = a.slice(start, a.length - end);
  const middleB = b.slice(start, b.length - end);
  const steps: Step[] =
    middleA.length * middleB.length > MAX_CELLS
      ? [...middleA.map(() => "removed" as const), ...middleB.map(() => "added" as const)]
      : lcsSteps(middleA, middleB);
  const middle: DiffLine[] = [];
  let i = 0;
  let j = 0;
  for (const step of steps) {
    if (step === "same") {
      middle.push({ kind: "same", text: middleA[i] ?? "", before: start + i + 1, after: start + j + 1 });
      i++;
      j++;
    } else if (step === "removed") {
      middle.push({ kind: "removed", text: middleA[i] ?? "", before: start + i + 1 });
      i++;
    } else {
      middle.push({ kind: "added", text: middleB[j] ?? "", after: start + j + 1 });
      j++;
    }
  }
  return [...kept(0, 0, start), ...middle, ...kept(a.length - end, b.length - end, end)];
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
