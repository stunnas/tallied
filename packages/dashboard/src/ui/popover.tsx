// A panel that opens from a button: shadcn's popover, on Radix's, which handles focus going in and back, Escape, a
// click outside and focus leaving it. It's drawn at the page's end, so nothing around its button clips it; Tab from it
// goes on to the control after its button (closing it), and Shift+Tab back to its button, as they would were the
// panel there. Floats on the raised shadow,
// styled with the dashboard's tokens.
import { Popover as Primitive } from "radix-ui";
import type { KeyboardEvent, ReactNode } from "react";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** The elements Tab stops at, in order: focusable, shown, and not taken out of the order (a roving group's other items). */
const tabStops = (root: ParentNode): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (element) => element.tabIndex >= 0 && element.checkVisibility(),
  );

/**
 * Tab from the panel: focus the control after the button that opened it, which closes the panel. Shift+Tab from its
 * first stop (or the panel itself): back to that button. The panel is drawn at the page's end, so either way the
 * browser's own order would leave it for the wrong place.
 */
function tabOut(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const panel = event.currentTarget;
  const opener = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(panel.id)}"]`);
  if (opener === null) return;
  if (event.shiftKey) {
    const first = tabStops(panel)[0];
    if (document.activeElement !== panel && document.activeElement !== first) return;
    event.preventDefault();
    opener.focus();
    return;
  }
  const order = tabStops(document).filter((element) => !panel.contains(element));
  const next = order[order.indexOf(opener) + 1];
  if (next === undefined) return;
  event.preventDefault();
  next.focus();
}

export function PopoverContent({
  children,
  label,
  align = "end",
  size = "menu",
}: {
  readonly children: ReactNode;
  readonly label: string;
  /** How wide it may be: a menu's width, or wider for text to read. */
  readonly size?: "menu" | "wide";
  readonly align?: "start" | "center" | "end";
}) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        align={align}
        sideOffset={MENU_OFFSET}
        aria-label={label}
        collisionPadding={MENU_EDGE}
        onKeyDown={tabOut}
        // Never wider or taller than the room Radix finds for it beside the window's edges; past that it scrolls.
        className={`pop-motion z-20 max-h-(--radix-popover-content-available-height) w-(--radix-popover-content-available-width) overflow-y-auto ${
          size === "wide" ? "max-w-problem" : "max-w-preset-menu"
        } rounded-lg border border-border bg-card p-3 text-text shadow-2`}
      >
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
