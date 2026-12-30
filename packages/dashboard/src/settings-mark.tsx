// The marks on Settings' controls (settings-marks.ts says which changes get which), each with Where it shows: a
// popover beside a pointer, and a sheet from the window's foot below the wide breakpoint, a phone's or a tablet's,
// listing what the change does in each output (What strangers see's rows that follow the setting), with a way to that
// section. A mark is told by its sign and its words, never by its color alone; each is 28px tall, as the button is.
import { Dialog } from "radix-ui";
import { type ReactNode, useState } from "react";
import { LABEL } from "./classes.ts";
import { useMedia } from "./media.ts";
import { MARK_NAMES, type MarkedSetting, type MarkKind } from "./settings-marks.ts";
import { OUTPUT_NAMES, OUTPUTS, SAME, type StrangerRow } from "./settings-strangers.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

/** A mark's and Where it shows' shape: 28px tall (4px above and below an 18px line, and the border). */
const CHIP = "inline-flex items-center gap-2 rounded-full border px-3 py-2 type-label";

/** A button in that shape: the touch height on a phone, as every control there is, and 28px beside a pointer. */
const CHIP_BUTTON = `${CHIP} glass min-h-touch cursor-pointer border-border text-text wide:min-h-0`;

/** Each mark's edge color, also the outline of what it changes on the profile card's preview. */
export const EDGE: Readonly<Record<MarkKind, string>> = {
  waits: "border-chart-2",
  more: "border-chart-4",
  less: "border-chart-3",
};

const INK: Readonly<Record<MarkKind, string>> = {
  waits: "text-chart-2",
  more: "text-chart-4",
  less: "text-chart-3",
};

/** Each mark's sign: a clock for what waits, a plus for more, a minus for less. */
function Sign({ kind }: { readonly kind: MarkKind }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`size-4 shrink-0 ${INK[kind]}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      {kind === "waits" ? (
        <>
          <circle cx="8" cy="8" r="6.2" />
          <path d="M8 4.8V8l2.2 1.6" />
        </>
      ) : kind === "more" ? (
        <path d="M8 3.5v9M3.5 8h9" />
      ) : (
        <path d="M3.5 8h9" />
      )}
    </svg>
  );
}

/** One mark, as a chip; `label` says it in other words, as a group held for approval does. */
export function MarkChip({ kind, label }: { readonly kind: MarkKind; readonly label?: string }) {
  return (
    <span className={`${CHIP} ${EDGE[kind]} whitespace-nowrap text-text`}>
      <Sign kind={kind} />
      {label ?? MARK_NAMES[kind]}
    </span>
  );
}

/** What a change does in each output: the rows of What strangers see that follow the setting, as Now → After. */
function WhereList({ rows }: { readonly rows: readonly StrangerRow[] }) {
  const outputs = OUTPUTS.filter((output) => rows.some((row) => row.output === output));
  return (
    <dl className="flex flex-col">
      {outputs.map((output) => (
        <div
          key={output}
          className="grid grid-cols-[minmax(0,var(--spacing-10))_minmax(0,1fr)] gap-4 border-t border-border py-4"
        >
          <dt className={LABEL}>{OUTPUT_NAMES[output].name}</dt>
          <dd className="flex flex-col gap-2 type-label">
            {rows
              .filter((row) => row.output === output)
              .map((row) => (
                <span key={row.what} className="min-w-0 break-words">
                  {row.what}: <span className="text-muted">{row.now}</span>
                  {row.after === undefined || row.after === SAME ? (
                    <span className="text-muted"> (unchanged)</span>
                  ) : (
                    <>
                      <span aria-hidden="true"> → </span>
                      <span className="sr-only"> becomes </span>
                      <span>{row.after}</span>
                    </>
                  )}
                </span>
              ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A control's marks and its Where it shows, for a setting the draft changes; nothing while it doesn't. `name` is the
 * setting's name, the panel's heading.
 */
export function Marks({
  id,
  name,
  setting,
  kinds,
  rows,
  onOpenStrangers,
}: {
  /** The marks' own id, which the setting's control points to with aria-describedby, so its marks are read with it. */
  readonly id: string;
  readonly name: string;
  readonly setting: MarkedSetting;
  readonly kinds: readonly MarkKind[];
  /** What strangers see's rows, of which the panel lists those following `setting`. */
  readonly rows: readonly StrangerRow[];
  readonly onOpenStrangers: () => void;
}) {
  if (kinds.length === 0) return null;
  const reached = rows.filter((row) => row.settings.includes(setting));
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span id={id} className="flex flex-wrap items-center gap-3">
        {kinds.map((kind) => (
          <MarkChip key={kind} kind={kind} />
        ))}
      </span>
      <WhereItShows name={name} onOpenStrangers={onOpenStrangers}>
        <WhereList rows={reached} />
      </WhereItShows>
    </div>
  );
}

const EYE = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    className="size-4 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
  >
    <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

/** The Where it shows button and its panel: a popover beside a pointer, a sheet below the wide breakpoint. */
function WhereItShows({
  name,
  children,
  onOpenStrangers,
}: {
  readonly name: string;
  readonly children: ReactNode;
  readonly onOpenStrangers: () => void;
}) {
  const narrow = useMedia(NARROW_MEDIA);
  const [open, setOpen] = useState(false);
  const button = (
    <button type="button" aria-label={`Where it shows: ${name}`} className={CHIP_BUTTON}>
      {EYE}
      Where it shows
    </button>
  );
  const body = (
    <>
      {children}
      <button
        type="button"
        className={`${CHIP_BUTTON} mt-3 self-start`}
        onClick={() => {
          setOpen(false);
          onOpenStrangers();
        }}
      >
        Open What strangers see
      </button>
    </>
  );
  if (narrow)
    return (
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>{button}</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="backdrop-scrim fixed inset-0 z-20" />
          <Dialog.Content
            aria-describedby={undefined}
            className="sheet-motion fixed inset-x-0 bottom-0 z-30 flex max-h-[calc(100dvh-var(--spacing-9))] flex-col gap-3 overflow-y-auto rounded-t-lg border border-border bg-card p-5 text-text shadow-3"
          >
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="type-title">
                <span className="sr-only">Where it shows: </span>
                {name}
              </Dialog.Title>
              <Dialog.Close className={CHIP_BUTTON}>Done</Dialog.Close>
            </div>
            <div className="flex flex-col">{body}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent label={`Where it shows: ${name}`} size="wide" align="start">
        <div className="flex flex-col p-2">
          <p className="pb-3 type-title">{name}</p>
          {body}
        </div>
      </PopoverContent>
    </Popover>
  );
}
