// Beside the narrow card, where the screen has room for it: what the card is as your site publishes it. Its file, its
// alt text and the README line Copy snippet gives, so the space the narrow card leaves says what you'd paste. (Its size
// is on the line above the card.)
import { LABEL } from "./classes.ts";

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
      <span key="file" className="type-label-mono text-text">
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
        className="block break-all rounded-md border border-border bg-page p-3 type-label-mono text-text"
      >
        {snippet}
      </code>,
    ],
  ] as const;
  return (
    <dl
      aria-label="This card"
      className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-5 gap-y-4"
    >
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className={`${LABEL} pt-1`}>{term}</dt>
          <dd className="min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
