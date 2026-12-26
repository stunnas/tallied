// The field each of Settings' lists adds an item with: Privacy's anonymous rows, and Names and reviews' owners and named
// repos. A label, the field and its button; then why the last Add was refused, as an alert; then a help line, or a
// status line that a field asking GitHub fills in. Add may take a moment (an owner waits for GitHub's answer), and the
// button does nothing more until it's back.

import { type ReactNode, type RefObject, useId, useState } from "react";
import { BUTTON, FIELD } from "./classes.ts";

export function AddField({
  label,
  placeholder,
  button,
  help,
  status,
  onAdd,
  onTyped,
  field,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly button: string;
  /** A line under the field, always read with it. */
  readonly help?: ReactNode;
  /** A live line under the field, for what's learned as it's typed; undefined for a field with none. */
  readonly status?: string | undefined;
  /** Adds what's typed, or says why it can't. */
  readonly onAdd: (typed: string) => string | undefined | Promise<string | undefined>;
  /** Told what's typed as it changes. */
  readonly onTyped?: (typed: string) => void;
  readonly field: RefObject<HTMLInputElement | null>;
}) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | undefined>(undefined);
  // Each refusal counts, so the same one twice is a new alert, which a screen reader reads again.
  const [refusals, setRefusals] = useState(0);
  const [adding, setAdding] = useState(false);
  const ids = useId();
  const type = (value: string) => {
    setTyped(value);
    setProblem(undefined);
    onTyped?.(value);
  };
  const described = [
    problem === undefined ? undefined : `${ids}-problem`,
    help === undefined ? undefined : `${ids}-help`,
    status === undefined ? undefined : `${ids}-status`,
  ].filter((id) => id !== undefined);
  return (
    <form
      className="flex flex-col gap-3 border-t border-border py-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (adding) return;
        setAdding(true);
        const form = event.currentTarget;
        const refuse = (refused: string) => {
          setProblem(refused);
          setRefusals((n) => n + 1);
        };
        void Promise.resolve()
          .then(() => onAdd(typed))
          .then(
            (refused) => {
              setAdding(false);
              if (refused !== undefined) {
                refuse(refused);
                return;
              }
              setProblem(undefined);
              type("");
              // Ready for another, as the button that was pressed has nothing more to do; unless, while Add waited,
              // focus moved on elsewhere, where it stays.
              const at = document.activeElement;
              if (at === null || at === document.body || form.contains(at)) field.current?.focus();
            },
            (error: unknown) => {
              console.error(error);
              setAdding(false);
              refuse("That couldn't be added. Try again.");
            },
          );
      }}
    >
      <label htmlFor={`${ids}-field`} className="type-label">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          ref={field}
          id={`${ids}-field`}
          value={typed}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="none"
          // Held while Add waits, so what it adds is what's in the field.
          readOnly={adding}
          aria-invalid={problem === undefined ? undefined : true}
          aria-describedby={described.join(" ")}
          onChange={(event) => type(event.currentTarget.value)}
          className={FIELD}
        />
        <button type="submit" aria-disabled={adding} className={`${BUTTON} shrink-0`}>
          {button}
        </button>
      </div>
      {problem === undefined ? null : (
        <p key={refusals} id={`${ids}-problem`} role="alert" className="type-label">
          {problem}
        </p>
      )}
      {help === undefined ? null : (
        <p id={`${ids}-help`} className="type-caption text-muted">
          {help}
        </p>
      )}
      {status === undefined ? null : (
        // Kept in the page while empty, so a screen reader is already listening when it fills.
        <p id={`${ids}-status`} role="status" className="type-caption text-muted">
          {problem === undefined ? status : ""}
        </p>
      )}
    </form>
  );
}
