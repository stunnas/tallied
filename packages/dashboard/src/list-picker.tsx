// A searchable list in a popover, for a setting with many values to pick from (Settings' time zone and hour): a button
// that names the setting and shows its value opens it. The list starts afresh each time it opens, in its own order (a
// search reorders it, best matches first, and it would keep that order once the search is cleared), with its search
// empty and focused, so typing and the arrow keys work at once, and with the value already chosen highlighted, so
// Enter straight away changes nothing.

import type { ConfigEdit } from "@tallied/core/edit-config";
import { Command } from "cmdk";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { TOUCH } from "./classes.ts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";

export function ListPicker({
  name,
  value,
  list,
  one,
  chosen,
  onEdit,
  children,
}: {
  /** The setting's name, for the button's label: "Time zone". */
  readonly name: string;
  /** The value the button shows. */
  readonly value: string;
  /** What the list holds, in lower case and plural: "time zones". */
  readonly list: string;
  /** One of them, in lower case: "time zone". */
  readonly one: string;
  /** The value of the item already chosen, highlighted when the list opens. */
  readonly chosen: string;
  /** Applies the edits an item makes. */
  readonly onEdit: (edits: readonly ConfigEdit[]) => void;
  /** The list's items, given the function that applies the edits and closes the list. */
  readonly children: (pick: (edits: readonly ConfigEdit[]) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [opening, setOpening] = useState(0);
  // Focus goes to the search on each opening, even one while the last closing still plays, when the list is still
  // there and no autofocus would run again.
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => search.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const pick = (edits: readonly ConfigEdit[]) => {
    setOpen(false);
    onEdit(edits);
  };
  const title = list.charAt(0).toUpperCase() + list.slice(1);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setQuery("");
          setOpening((count) => count + 1);
        }
      }}
    >
      <PopoverTrigger
        aria-label={`${name}: ${value}`}
        className={`${TOUCH} glass cursor-pointer justify-between gap-3 justify-self-start rounded-md px-4 type-label wide:h-tab`}
      >
        {value}
      </PopoverTrigger>
      <PopoverContent label={title}>
        <Command key={opening} label={`Search ${list}`} defaultValue={chosen} loop className="flex flex-col gap-3">
          <Command.Input
            ref={search}
            value={query}
            onValueChange={setQuery}
            placeholder={`Search ${list}`}
            className="h-touch rounded-md border border-border bg-page px-4 type-label text-text placeholder:text-muted wide:h-tab"
          />
          <Command.List label={title} className="max-h-preset-list overflow-y-auto p-1">
            <Command.Empty className="p-3 type-caption text-muted">No {one} matches.</Command.Empty>
            {children(pick)}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function ListItem({
  value,
  label,
  chosen = false,
  onPick,
}: {
  readonly value: string;
  readonly label: string;
  readonly chosen?: boolean;
  readonly onPick: () => void;
}) {
  return (
    // The row the arrow keys are on is drawn as the Card studio's preset menu draws it: filled, with the accent's
    // outline, so it stands out on the popover's card.
    <Command.Item
      value={value}
      onSelect={onPick}
      className="flex min-h-touch cursor-pointer items-center justify-between gap-3 rounded-md px-3 type-label data-[selected=true]:bg-accent-soft data-[selected=true]:outline-2 data-[selected=true]:outline-accent data-[selected=true]:outline-offset-[calc(var(--spacing-1)*-1)] wide:min-h-tab"
    >
      {label}
      {chosen ? <span className="type-label-mono text-muted">Chosen</span> : null}
    </Command.Item>
  );
}
