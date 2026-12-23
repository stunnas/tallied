// Class lists the pages share, so their labels and controls match.

/** A small label above a figure or a control. */
export const LABEL = "type-label-mono text-muted uppercase";
/**
 * Links and controls are at least the touch height on phones; tighter beside a pointer, but never under 24px, the
 * smallest target WCAG 2.2 AA asks for (2.5.8, Target Size).
 */
export const TOUCH = "inline-flex min-h-touch items-center wide:min-h-6";
/** A button on the page's glass, as the header's menus are: a pill with its label (Settings and Approve and run). */
export const BUTTON = `${TOUCH} glass cursor-pointer justify-center rounded-full px-5 type-label text-text wide:h-tab aria-disabled:cursor-wait`;
