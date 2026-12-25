// An on/off switch: shadcn's, on Radix's, a button with the switch role that Space and Enter flip. Styled with the
// dashboard's tokens as a pair that holds in light and dark: off, the text color's thumb on the segment track; on, the
// page color's thumb at the end of a track filled with the accent.
// Its hit area reaches past the track to the touch height, so it's easy to press on a phone.
import { Switch as Primitive } from "radix-ui";

export function Switch({
  label,
  checked,
  onChange,
  disabled = false,
  describedBy,
}: {
  /** The switch's name for a screen reader: the setting it turns on. */
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean;
  /** The id of what describes the switch beyond its name, such as the marks its change gets. */
  readonly describedBy?: string | undefined;
}) {
  return (
    <Primitive.Root
      aria-label={label}
      aria-describedby={describedBy}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      className="segment-track relative flex justify-self-start h-7 w-8 shrink-0 cursor-pointer rounded-full p-1 after:absolute after:-inset-3 after:content-[''] disabled:cursor-default data-[state=checked]:justify-end data-[state=checked]:bg-accent"
    >
      <Primitive.Thumb className="block aspect-square h-full rounded-full bg-text data-[state=checked]:bg-page" />
    </Primitive.Root>
  );
}
