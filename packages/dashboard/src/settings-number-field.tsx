// A number typed in Settings, as Languages' two fields take it: it keeps what the reader types, says under the field
// when it can't read it (a blank field only once focus leaves it, so clearing it to type another number isn't
// announced), and says when the run would refuse the number the draft now has, which the problems above name.
import { useId, useState } from "react";
import { FIELD } from "./classes.ts";

/**
 * A number as typed. It edits the draft with each number it reads, which the draft then checks as the run does, and
 * takes the draft's value again when that changes from elsewhere, as on Undo.
 */
export function NumberField({
  label,
  value,
  describedBy,
  aboutId,
  refused,
  parse,
  invalid,
  inputMode,
  onValue,
}: {
  readonly label: string;
  readonly value: string;
  /** The field's marks, while it has any. */
  readonly describedBy: string | undefined;
  /** What the setting does, read with the field. */
  readonly aboutId: string;
  /** Whether the run would refuse the number in the draft, which the problems above name. */
  readonly refused: boolean;
  readonly parse: (typed: string) => number | undefined;
  /** What the field says when it can't read what's typed. */
  readonly invalid: string;
  /** The keyboard a phone shows: numeric for a whole number, decimal for a share. */
  readonly inputMode: "numeric" | "decimal";
  readonly onValue: (value: number) => void;
}) {
  const [typed, setTyped] = useState(value);
  const [from, setFrom] = useState(value);
  if (value !== from) {
    setFrom(value);
    if (parse(typed) !== parse(value)) setTyped(value);
  }
  const [left, setLeft] = useState(false);
  const wrong = parse(typed) === undefined;
  const says = wrong && (left || typed.trim() !== "");
  const ids = useId();
  const messageId = `${ids}-problem`;
  const refusedId = `${ids}-refused`;
  return (
    <span className="flex flex-col gap-2 wide:items-end">
      <input
        aria-label={label}
        aria-invalid={wrong || refused}
        aria-describedby={[
          aboutId,
          describedBy,
          says ? messageId : undefined,
          !wrong && refused ? refusedId : undefined,
        ]
          .filter(Boolean)
          .join(" ")}
        inputMode={inputMode}
        value={typed}
        spellCheck={false}
        onBlur={() => setLeft(true)}
        onChange={(event) => {
          const next = event.currentTarget.value;
          setLeft(false);
          setTyped(next);
          const number = parse(next);
          if (number !== undefined) onValue(number);
        }}
        className={`${FIELD} w-10 flex-none text-right`}
      />
      {says ? (
        <span id={messageId} role="alert" className="type-label">
          {invalid}
        </span>
      ) : !wrong && refused ? (
        <span id={refusedId} className="type-label">
          The run would refuse this number: the problems above say why.
        </span>
      ) : null}
    </span>
  );
}
