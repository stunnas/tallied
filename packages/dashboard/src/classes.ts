// Class lists the pages share, so their labels and controls match.

/** A small label above a figure or a control. */
export const LABEL = "type-label-mono text-muted uppercase";
/**
 * Links and controls are at least the touch height on phones; tighter beside a pointer, but never under 24px, the
 * smallest target WCAG 2.2 AA asks for (2.5.8, Target Size).
 */
export const TOUCH = "inline-flex min-h-touch items-center wide:min-h-6";
/** A link-styled button beside a list item, as Remove: muted and underlined. */
export const TEXT_LINK = `${TOUCH} cursor-pointer px-3 type-label text-muted underline underline-offset-(--spacing-2)`;
/** A button on the page's glass, as the header's menus are: a pill with its label (Settings and Approve and run). */
export const BUTTON = `${TOUCH} glass cursor-pointer justify-center rounded-full px-5 type-label text-text wide:h-tab aria-disabled:cursor-wait`;
/**
 * A text field: on the card's fill, the touch height on phones and the tab height beside a pointer. Its edge is the
 * muted text color, which stands 3:1 against the card in both modes, as a control's edge must (WCAG 1.4.11); a field
 * the page refuses (aria-invalid) takes the text color's edge, and its message says why.
 */
export const FIELD =
  "h-touch min-w-0 flex-1 rounded-md border border-muted bg-card px-4 type-label-mono text-text placeholder:text-muted aria-invalid:border-text wide:h-tab";
/**
 * The page's primary action as a pill, filled as the Card studio's Copy snippet is (the token file's action colors, the
 * same in both modes): Settings' Review and save and Save as pull request, so the step forward stands apart from
 * Discard beside it. Its border is transparent, the same width as the glass pills' edge, so it keeps their size and an
 * outline where forced colors drop the fill.
 */
export const PRIMARY_BUTTON = `${TOUCH} cursor-pointer justify-center rounded-full border border-transparent bg-action-fill px-5 type-label text-action-text wide:h-tab aria-disabled:cursor-wait`;
