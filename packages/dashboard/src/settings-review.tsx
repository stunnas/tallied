// The changes Settings shows before saving: tallied.yml's removed and added lines (settings-diff.ts), marked by sign
// and by name, not by colour alone, with unchanged lines folded away. The box is a named region a keyboard can reach,
// so a long line that runs past its edge can be scrolled to.
import type { DiffPart } from "./settings-diff.ts";

export function Diff({ parts, labelledBy }: { readonly parts: readonly DiffPart[]; readonly labelledBy: string }) {
  return (
    <section
      aria-labelledby={labelledBy}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a box that scrolls sideways is reachable by Tab, so a keyboard can scroll it.
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-border bg-card p-5"
    >
      <ol className="flex min-w-max flex-col type-label-mono">
        {parts.map((part, index) =>
          "folded" in part ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt whole from the same text each time.
            <li key={index} className="py-2 text-muted">
              {part.folded === 1 ? "1 unchanged line" : `${part.folded} unchanged lines`}
            </li>
          ) : (
            part.lines.map((line) => (
              <li
                key={`${line.kind} ${line.line}`}
                className={`flex gap-3 whitespace-pre ${line.kind === "same" ? "text-muted" : "text-text"}`}
              >
                <span aria-hidden="true" className="w-4 shrink-0">
                  {line.kind === "added" ? "+" : line.kind === "removed" ? "−" : ""}
                </span>
                <span className="sr-only">
                  {line.kind === "added" ? "Added: " : line.kind === "removed" ? "Removed: " : ""}
                </span>
                <span className={line.kind === "removed" ? "line-through" : ""}>
                  {line.text === "" ? " " : line.text}
                </span>
              </li>
            ))
          ),
        )}
      </ol>
    </section>
  );
}
