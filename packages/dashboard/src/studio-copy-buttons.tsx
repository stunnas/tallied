// The Card studio's Copy button: Copy snippet, which gives the card's <img> line, and beside it a menu with Copy
// settings, the lines of tallied.yml's cards section that would publish the chosen look (there only when it isn't
// tallied.yml's; the item says so otherwise). One control, the same width for every card, so nothing beside it moves.
// Each copy shows a toast (ui/toast.tsx) with exactly what went to the clipboard and where to paste it. Where the browser
// doesn't allow copying, the toast stays until closed and shows the text selected, so it can be copied by hand.
import { useEffect, useRef, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu.tsx";
import { Toast } from "./ui/toast.tsx";

type Copy = "snippet" | "settings";

interface Shown {
  readonly what: Copy;
  readonly text: string;
  readonly copied: boolean;
  /** Each copy counts, so copying again shows a new toast. */
  readonly count: number;
}

const HINTS: Readonly<Record<Copy, string>> = {
  snippet: "Paste it into your profile README. It shows the card your site publishes, in tallied.yml's look.",
  settings:
    "Paste these under cards: in tallied.yml (add a cards: line if it has none), in place of any of the same name. " +
    "The next run publishes this look.",
};

const FILL = "h-touch cursor-pointer bg-action-fill type-label text-action-text disabled:cursor-wait wide:h-tab";

export function CopyButtons({
  ready,
  snippet,
  settings,
  published,
}: {
  /** Whether the card shown is the one chosen; until then the button is there but disabled. */
  readonly ready: boolean;
  readonly snippet: string;
  /** The settings to copy, when the chosen look isn't tallied.yml's. */
  readonly settings?: string;
  /** tallied.yml's look, in words, when the chosen one isn't it: the look the snippet's image is drawn in. */
  readonly published?: string;
}) {
  const [shown, setShown] = useState<Shown | undefined>(undefined);
  // The toast stays mounted once shown, so it can animate out when it closes.
  const [open, setOpen] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);

  const copy = (what: Copy, value: string) =>
    // Where the browser has no clipboard here (an insecure page, some embedded views), the call itself throws.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(value))
      .then(
        () => true,
        () => false,
      )
      .then((copied) => {
        setShown((was) => ({ what, text: value, copied, count: (was?.count ?? 0) + 1 }));
        setOpen(true);
      });

  // Not copied: the text is selected, ready for the reader's own copy.
  useEffect(() => {
    if (shown !== undefined && !shown.copied) text.current?.select();
  }, [shown]);

  return (
    <div className="flex shrink-0">
      <button
        type="button"
        disabled={!ready}
        onClick={() => void copy("snippet", snippet)}
        className={`${FILL} rounded-l-full pr-4 pl-6`}
      >
        Copy snippet
      </button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          disabled={!ready}
          aria-label="More to copy"
          className={`${FILL} flex items-center action-divider rounded-r-full border-l pr-4 pl-3`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className="size-5"
          >
            <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            disabled={settings === undefined}
            onSelect={() => {
              if (settings !== undefined) void copy("settings", settings);
            }}
          >
            <span className="flex flex-col">
              Copy settings
              <span className="type-caption text-muted">
                {settings === undefined ? "This look is tallied.yml's already" : "The lines for tallied.yml"}
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {shown === undefined ? null : (
        <Toast
          key={shown.count}
          open={open}
          onOpenChange={setOpen}
          // Not copied: it stays until closed, so there's time to copy by hand; copied, the provider's time.
          {...(shown.copied ? {} : { duration: Number.POSITIVE_INFINITY })}
          title={shown.copied ? `Copied the ${shown.what}` : "Your browser didn't allow copying: copy it from here"}
        >
          <textarea
            ref={text}
            readOnly
            value={shown.text}
            aria-label={shown.what === "snippet" ? "The snippet" : "The settings"}
            // The snippet is one long line that wraps, so it gets room for several; the settings, a line each.
            rows={shown.what === "snippet" ? 5 : Math.min(6, shown.text.split("\n").length + 1)}
            className="w-full resize-none rounded-md border border-border bg-page p-3 type-label-mono text-text"
          />
          <p className="type-caption text-muted">
            {shown.what === "snippet" && published !== undefined
              ? `Paste it into your profile README. Its image is your published look (${published}), not the one ` +
                "chosen here, until Copy settings is in tallied.yml and the next run redraws it at the same address."
              : HINTS[shown.what]}
          </p>
        </Toast>
      )}
    </div>
  );
}
