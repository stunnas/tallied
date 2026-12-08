// A menu that opens from a button: shadcn's dropdown menu, on Radix's, with its keyboard (arrows, typeahead, Escape)
// and focus handled, floating on the raised shadow. Styled with the dashboard's tokens.
import { DropdownMenu as Primitive } from "radix-ui";
import type { ReactNode } from "react";

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuRadioGroup = Primitive.RadioGroup;

export function DropdownMenuContent({
  children,
  align = "end",
  label,
}: {
  readonly children: ReactNode;
  readonly align?: "start" | "center" | "end";
  readonly label?: string;
}) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        align={align}
        sideOffset={MENU_OFFSET}
        collisionPadding={MENU_EDGE}
        aria-label={label}
        className="pop-motion z-20 flex min-w-menu flex-col gap-1 rounded-lg border border-border bg-card p-2 text-text shadow-2"
      >
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  );
}

const ITEM =
  "flex min-h-touch cursor-pointer select-none items-center gap-3 rounded-md px-3 type-body outline-none data-[disabled]:cursor-default data-[highlighted]:bg-accent-soft data-[highlighted]:outline-2 data-[highlighted]:outline-accent data-[highlighted]:outline-offset-[calc(var(--spacing-1)*-1)] data-[disabled]:text-muted wide:min-h-tab";

/** A choice in a menu's radio group, with a check on the chosen one. */
export function DropdownMenuRadioItem({ value, children }: { readonly value: string; readonly children: ReactNode }) {
  return (
    <Primitive.RadioItem value={value} className={ITEM}>
      <span className="flex size-5 items-center justify-center">
        <Primitive.ItemIndicator>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
            className="size-5 text-accent"
          >
            <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Primitive.ItemIndicator>
      </span>
      {children}
    </Primitive.RadioItem>
  );
}

/** An action in a menu. */
export function DropdownMenuItem({
  children,
  onSelect,
  disabled = false,
}: {
  readonly children: ReactNode;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
}) {
  return (
    <Primitive.Item className={ITEM} onSelect={onSelect} disabled={disabled}>
      {children}
    </Primitive.Item>
  );
}

export function DropdownMenuLabel({ children }: { readonly children: ReactNode }) {
  return <Primitive.Label className="px-3 py-2 type-label-mono text-muted uppercase">{children}</Primitive.Label>;
}
