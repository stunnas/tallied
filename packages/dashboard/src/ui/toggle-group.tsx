// A row of pill toggles, one chosen: shadcn's toggle group, on Radix's, so the arrow keys move between the choices
// and only the chosen one is a Tab stop. Styled with the dashboard's tokens: a track (segment-track) under pills, the
// chosen one filled with the text color; at least the touch height on phones and the tab height beside a pointer.
import { ToggleGroup as Primitive } from "radix-ui";
import type { ReactNode } from "react";

export function ToggleGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  children,
  className = "",
  disabled = false,
  describedBy,
}: {
  /** The group's name for a screen reader. */
  readonly label: string;
  readonly value: T;
  /** Every value a pill in it has, so a pick is checked rather than cast. */
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
  readonly children: ReactNode;
  readonly className?: string;
  /** Shows the chosen value without letting it change: still announced, as disabled radios. */
  readonly disabled?: boolean;
  /** The id of what describes the group beyond its name, such as the marks its change gets. */
  readonly describedBy?: string | undefined;
}) {
  return (
    <Primitive.Root
      type="single"
      aria-label={label}
      aria-describedby={describedBy}
      value={value}
      disabled={disabled}
      // A pill already chosen stays chosen: there's always one.
      onValueChange={(next) => {
        const picked = options.find((option) => option === next);
        if (picked !== undefined) onChange(picked);
      }}
      className={className}
    >
      {children}
    </Primitive.Root>
  );
}

/** One pill in a ToggleGroup's track. */
export function TogglePill({ value, children }: { readonly value: string; readonly children: ReactNode }) {
  return (
    <Primitive.Item
      value={value}
      className="h-touch cursor-pointer whitespace-nowrap data-disabled:cursor-default rounded-full px-4 type-label text-text data-[state=on]:bg-text data-[state=on]:text-page wide:h-tab"
    >
      {children}
    </Primitive.Item>
  );
}
