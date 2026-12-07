// The stat deck's keyboard: the tab a key moves to, as the ARIA tabs pattern has it. The arrows wrap around at either
// end, and Home and End go to the first and last tab.

/** The tab `key` moves to from `at`, among `length` tabs; undefined for a key the tab list doesn't use. */
export function tabFor(key: string, at: number, length: number): number | undefined {
  if (length === 0) return undefined;
  switch (key) {
    case "ArrowRight":
      return (at + 1) % length;
    case "ArrowLeft":
      return (at - 1 + length) % length;
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return undefined;
  }
}
