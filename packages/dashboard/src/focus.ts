// Where focus goes when the control that had it is taken away, shared by Settings and the Overview's Approve and run.

/** Whether focus is nowhere: on the page itself, as when the control that had it was taken away. */
export const focusLost = () => document.activeElement === null || document.activeElement === document.body;
