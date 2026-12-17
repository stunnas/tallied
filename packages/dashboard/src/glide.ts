// Help's glide to a section: the reading column's scroll, or the window's where the column doesn't scroll on its own,
// eased from where it is to the section's top over the motion tokens' duration.slow with ease.standard (theme.css'
// --duration-slow and --ease-standard), and straight there with reduced motion.

/** A CSS cubic-bezier() as a function from time (0 to 1) to progress; linear when the text isn't one. */
export function easeOf(text: string): (time: number) => number {
  const numbers = /cubic-bezier\(([^)]*)\)/.exec(text)?.[1]?.split(",").map(Number);
  if (numbers?.length !== 4 || numbers.some((n) => !Number.isFinite(n))) return (time) => time;
  const [x1, y1, x2, y2] = numbers as [number, number, number, number];
  const at = (t: number, a: number, b: number) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  return (time) => {
    if (time <= 0) return 0;
    if (time >= 1) return 1;
    // The curve's x rises with t, so halving finds the t whose x is the time.
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (at(mid, x1, x2) < time) low = mid;
      else high = mid;
    }
    return at((low + high) / 2, y1, y2);
  };
}

/** Scrolls `target` to the top of `column`, or of the window when the column doesn't scroll; returns a stop. */
export function glide(target: HTMLElement, column: HTMLElement | null, still: boolean): () => void {
  const own = column !== null && getComputedStyle(column).overflowY !== "visible";
  const scroller = own ? column : (document.scrollingElement as HTMLElement | null);
  if (scroller === null) return () => undefined;
  const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const offset = own ? scroller.getBoundingClientRect().top : 0;
  const from = scroller.scrollTop;
  const to = Math.min(
    Math.max(0, from + target.getBoundingClientRect().top - offset - margin),
    scroller.scrollHeight - scroller.clientHeight,
  );
  const root = getComputedStyle(document.documentElement);
  const duration = Number.parseFloat(root.getPropertyValue("--duration-slow")) || 0;
  if (still || duration <= 0 || Math.abs(to - from) < 1) {
    scroller.scrollTop = to;
    return () => undefined;
  }
  const ease = easeOf(root.getPropertyValue("--ease-standard"));
  const start = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const time = Math.min(1, (now - start) / duration);
    scroller.scrollTop = from + (to - from) * ease(time);
    if (time < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
