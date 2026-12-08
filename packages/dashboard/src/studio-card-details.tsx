// The ⓘ button beside the card's size, and what it opens: the card as your site publishes it. Its look, its file, its
// alt text and the README line Copy snippet gives, in a popover (ui/popover.tsx), for any card at either width. The
// snippet points at the image the site publishes, which is drawn in tallied.yml's look; a look chosen here that isn't
// it says so, and how it gets there.
import { LABEL } from "./classes.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

export function CardDetails({
  file,
  alt,
  snippet,
  look,
  published,
}: {
  readonly file: string;
  readonly alt: string;
  readonly snippet: string;
  /** The chosen look, in words. */
  readonly look: string;
  /** tallied.yml's look, in words, when the chosen one isn't it. */
  readonly published?: string;
}) {
  const rows = [
    [
      "Look",
      <span key="look" className="flex flex-col gap-2">
        <span className="type-body text-text">{look}</span>
        <span className="type-caption text-muted">
          {published === undefined
            ? "Published: the snippet's image is drawn in this look, from tallied.yml."
            : `Not published yet. The snippet's image is drawn in tallied.yml's look (${published}) until you paste ` +
              "Copy settings into tallied.yml; the next run then redraws it, at the same address."}
        </span>
      </span>,
    ],
    [
      "File",
      <span key="file" className="type-label-mono text-text normal-case">
        {file}
      </span>,
    ],
    [
      "Alt text",
      <span key="alt" className="type-body text-text">
        {alt}
      </span>,
    ],
    [
      "Snippet",
      <code
        key="snippet"
        className="block max-h-preset-list overflow-y-auto break-all rounded-md border border-border bg-page p-3 type-label-mono text-text normal-case"
      >
        {snippet}
      </code>,
    ],
  ] as const;
  // On a phone each label sits over its value, so the text has the panel's whole width.
  return (
    <Popover>
      <PopoverTrigger
        aria-label={published === undefined ? "About this card" : "About this card, not published yet"}
        className="glass relative flex size-touch shrink-0 wide:size-round cursor-pointer items-center justify-center rounded-full text-text normal-case"
      >
        {/* Not published yet: on a phone, where the line beside it has no room for the words, a dot in the accent. */}
        {published === undefined ? null : (
          <span aria-hidden="true" className="absolute top-0 right-0 size-3 rounded-full bg-accent wide:hidden" />
        )}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-5"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" strokeLinecap="round" />
        </svg>
      </PopoverTrigger>
      <PopoverContent label="About this card" size="wide">
        <dl className="grid grid-cols-1 gap-x-5 gap-y-2 p-2 wide:grid-cols-[auto_minmax(0,1fr)] wide:gap-y-4">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className={`${LABEL} pt-1`}>{term}</dt>
              <dd className="mb-3 min-w-0 wide:mb-0">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
