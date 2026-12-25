// The wiring of a row of tabs, as the ARIA tabs pattern has it, for Settings' tab rows (Review and save's, and What
// strangers see's): the arrow keys, Home and End move the selection and focus with it (tabs.ts says where), and only
// the selected tab is a Tab stop. The Overview's stat deck keeps its own, as it also takes swipes and buttons.
import { type KeyboardEvent, useRef } from "react";
import { tabFor } from "./tabs.ts";

/** Each tab's props, and the row's key handler, for tabs `ids` with `value` selected, as `prefix`-<id>. */
export function useTabList<T extends string>(
  ids: readonly T[],
  value: T,
  onChange: (id: T) => void,
  prefix: string,
  panel: string,
) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const at = ids.indexOf(value);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = tabFor(event.key, at, ids.length);
    const to = next === undefined ? undefined : ids[next];
    if (next === undefined || to === undefined) return;
    event.preventDefault();
    onChange(to);
    buttons.current[next]?.focus();
  };
  const tab = (id: T) => {
    const i = ids.indexOf(id);
    return {
      ref: (el: HTMLButtonElement | null) => {
        buttons.current[i] = el;
      },
      type: "button" as const,
      role: "tab" as const,
      id: `${prefix}-${id}`,
      "aria-selected": id === value,
      "aria-controls": panel,
      tabIndex: id === value ? 0 : -1,
      onClick: () => onChange(id),
    };
  };
  return { onKeyDown, tab, labelledBy: `${prefix}-${value}` };
}
