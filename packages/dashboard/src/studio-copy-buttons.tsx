// The Card studio's Copy buttons, and the panel that shows what was copied. Copy snippet, always at the end so it never
// moves, gives the card's <img> line; Copy settings, before it and there only when the chosen look isn't tallied.yml's,
// gives the lines of its cards section to change.
// After a copy the panel shows exactly what went to the clipboard and where to paste it, until it's closed (its button,
// Escape or a click outside) or the next copy. Where the browser doesn't allow copying, the panel shows the text
// selected, so it can be copied by hand. Its heading is announced.
import { useEffect, useRef, useState } from "react";

type Copy = "snippet" | "settings";

interface Shown {
  readonly what: Copy;
  readonly text: string;
  readonly copied: boolean;
  /** Each copy counts, so copying the same thing again is announced again. */
  readonly count: number;
}

const HINTS: Readonly<Record<Copy, string>> = {
  snippet: "Paste it into your profile README. It shows the card your site publishes, in tallied.yml's look.",
  settings:
    "Paste these under cards: in tallied.yml (add a cards: line if it has none), in place of any of the same name. " +
    "The next run publishes this look.",
};

export function CopyButtons({
  ready,
  snippet,
  settings,
}: {
  /** Whether the card shown is the one chosen; until then the buttons are there but disabled. */
  readonly ready: boolean;
  readonly snippet: string;
  readonly settings?: string;
}) {
  const [shown, setShown] = useState<Shown | undefined>(undefined);
  const panel = useRef<HTMLElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);

  const copy = (what: Copy, value: string) =>
    // Where the browser has no clipboard here (an insecure page, some embedded views), the call itself throws.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(value))
      .then(
        () => true,
        () => false,
      )
      .then((copied) => setShown((was) => ({ what, text: value, copied, count: (was?.count ?? 0) + 1 })));

  // Not copied: the text is selected, ready for the reader's own copy.
  useEffect(() => {
    if (shown !== undefined && !shown.copied) text.current?.select();
  }, [shown]);
  useEffect(() => {
    if (shown === undefined) return;
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !panel.current?.contains(event.target as Node)) {
        setShown(undefined);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [shown]);

  return (
    <div className="relative flex flex-wrap items-center justify-end gap-3">
      {settings === undefined ? null : (
        <button
          type="button"
          disabled={!ready}
          onClick={() => void copy("settings", settings)}
          className="glass h-touch cursor-pointer rounded-full px-6 type-label text-text disabled:cursor-wait"
        >
          Copy settings
        </button>
      )}
      <button
        type="button"
        disabled={!ready}
        onClick={() => void copy("snippet", snippet)}
        className="h-touch cursor-pointer rounded-full bg-action-fill px-6 type-label text-action-text disabled:cursor-wait"
      >
        Copy snippet
      </button>
      {/* The heading is announced; the text and hint are there to read. */}
      <div aria-live="polite" className="sr-only">
        {shown === undefined ? null : (
          <span key={shown.count}>
            {shown.copied
              ? `Copied the ${shown.what}.`
              : `Your browser didn't allow copying. The ${shown.what} is selected to copy.`}
          </span>
        )}
      </div>
      {shown === undefined ? null : (
        <section
          ref={panel}
          aria-label={shown.copied ? `Copied the ${shown.what}` : `The ${shown.what} to copy`}
          className="absolute right-0 bottom-full z-10 mb-3 flex w-screen max-w-preset-menu flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-2"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="type-label text-text">
              {shown.copied ? `Copied the ${shown.what}` : "Your browser didn't allow copying: copy it from here"}
            </span>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setShown(undefined)}
              className="flex size-round shrink-0 cursor-pointer items-center justify-center rounded-full text-muted"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
                className="size-5"
              >
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <textarea
            ref={text}
            readOnly
            value={shown.text}
            aria-label={shown.what === "snippet" ? "The snippet" : "The settings"}
            // The snippet is one long line that wraps, so it gets room for several; the settings, a line each.
            rows={shown.what === "snippet" ? 5 : Math.min(6, shown.text.split("\n").length + 1)}
            className="w-full resize-none rounded-md border border-border bg-page p-3 type-label-mono text-text"
          />
          <p className="type-caption text-muted">{HINTS[shown.what]}</p>
        </section>
      )}
    </div>
  );
}
