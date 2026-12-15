// The install wait's keys: one key at a time from the terminal, unechoed (raw mode), so the status line above isn't
// disturbed. Enter checks now, s skips, Ctrl-D (the end of input) skips too, and Ctrl-C still stops the command, as
// raw mode would otherwise swallow it. Raw mode is turned off however the read ends.

/** What a chunk read in raw mode means, by its first character (a paste or fast typing arrives as one chunk). */
export function keyMeaning(data: string): "check" | "skip" | "interrupt" | undefined {
  const first = data.charAt(0);
  if (first === "\u0003") return "interrupt";
  if (first === "\r" || first === "\n") return "check";
  if (first === "s" || first === "S" || first === "\u0004") return "skip";
  return undefined;
}

/** The terminal's input, as much of it as a key read uses: process.stdin, or a test's own. */
export interface KeyInput {
  readonly isTTY?: boolean;
  setRawMode(on: boolean): unknown;
  resume(): unknown;
  pause(): unknown;
  on(event: "data", listener: (data: Buffer) => void): unknown;
  removeListener(event: "data", listener: (data: Buffer) => void): unknown;
}

/**
 * One key's meaning from `input`: undefined without a terminal, once the signal stops it, or on Ctrl-C, after which
 * `interrupt` runs (for the real terminal: end the status line, then stop the command as Ctrl-C would).
 */
export function readKey(
  input: KeyInput,
  signal: AbortSignal,
  interrupt: () => void,
): Promise<"check" | "skip" | undefined> {
  if (input.isTTY !== true || signal.aborted) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const finish = (answer: "check" | "skip" | undefined) => {
      input.removeListener("data", onData);
      signal.removeEventListener("abort", onAbort);
      input.setRawMode(false);
      input.pause();
      resolve(answer);
    };
    const onData = (data: Buffer) => {
      const meaning = keyMeaning(data.toString("utf8"));
      if (meaning === "interrupt") {
        finish(undefined);
        interrupt();
      } else if (meaning !== undefined) finish(meaning);
    };
    const onAbort = () => finish(undefined);
    signal.addEventListener("abort", onAbort, { once: true });
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}
