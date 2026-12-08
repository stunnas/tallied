// The ⓘ button beside the card's size, and what it opens: the card as your site publishes it. Its file, its alt text
// and the README line Copy snippet gives, in a popover (ui/popover.tsx), for any card at either width.
import { LABEL } from "./classes.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

export function CardDetails({
  file,
  alt,
  snippet,
}: {
  readonly file: string;
  readonly alt: string;
  readonly snippet: string;
}) {
  const rows = [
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
        className="block max-h-preset-menu overflow-y-auto break-all rounded-md border border-border bg-page p-3 type-label-mono text-text normal-case"
      >
        {snippet}
      </code>,
    ],
  ] as const;
  return (
    <Popover>
      <PopoverTrigger
        aria-label="About this card"
        className="glass flex size-round cursor-pointer items-center justify-center rounded-full text-text normal-case"
      >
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
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-4 p-2">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className={`${LABEL} pt-1`}>{term}</dt>
              <dd className="min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
