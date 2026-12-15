// How the command's lines look in a terminal. The steps say plain text with a tone (what kind of line it is); this
// turns it into the line printed: step headings, ✔ for what's done, ! for what needs a look, ✖ for what stopped the
// setup, faint for side notes only (never for something to act on). Colour only where colourOn allows it (a terminal,
// not TERM=dumb, NO_COLOR unset); the symbols and layout stay without it, and nothing that matters is in a colour a light theme can
// wash out: addresses are underlined, warnings bold. Every line is made printable first, so text from GitHub or
// Cloudflare can't steer the terminal.
//
// Every web address goes on a line of its own, so a terminal that finds links by itself (⌘-double-click in macOS
// Terminal) takes the whole address and nothing after it: one that ends a line after ": " moves down as it is, and any
// other is marked [1], [2]... in the sentence and listed below it.
//
// A status line is one line redrawn in place with a spinner, for a wait; outside a terminal it prints each new text once
// as a plain line instead, so a log shows the same changes. Where motion is off (still: NO_COLOR, TERM=dumb or CI set)
// the spinner is a fixed marker, redrawn only when the text changes.

import { printable } from "./wrangler.ts";

/** What kind of line it is. */
export type Tone = "title" | "step" | "ok" | "warn" | "fail" | "note" | "link" | "plain";

/** Says one line, plain text, with its tone (plain when left out). */
export type Say = (line: string, tone?: Tone) => void;

/** A line redrawn in place while something is waited for. */
export interface Status {
  /** Changes its text. */
  update(text: string): void;
  /** Removes it, leaving the terminal as it was before it started. */
  stop(): void;
}

/** Starts a status line. */
export type StartStatus = (text: string) => Status;

const ESC = "\u001b";
const style = (codes: string, text: string, colour: boolean) => (colour ? `${ESC}[${codes}m${text}${ESC}[0m` : text);
const bold = (text: string, colour: boolean) => style("1", text, colour);
const dim = (text: string, colour: boolean) => style("2", text, colour);
const underline = (text: string, colour: boolean) => style("4", text, colour);
const green = (text: string, colour: boolean) => style("32", text, colour);
const red = (text: string, colour: boolean) => style("31", text, colour);

/** A web address in a line, without the punctuation that ends a sentence after it. */
const ADDRESS = /https?:\/\/[^\s()<>"']+?(?=[.,;:!?]*(?:[\s()<>"']|$))/g;

/** The text and the web addresses lifted out of it: each on its own line, marked in the text when it's mid-sentence. */
export function liftLinks(text: string): { readonly text: string; readonly links: readonly string[] } {
  const found = [...text.matchAll(ADDRESS)].map((match) => match[0]);
  if (found.length === 0) return { text, links: [] };
  if (text.trim() === found[0] && found.length === 1) return { text: "", links: found };
  // One address that ends the line after ": " moves down without a mark: "Published: <address>".
  const last = found[0] ?? "";
  if (found.length === 1 && /:\s$/.test(text.slice(0, text.length - last.length)) && text.endsWith(last))
    return { text: text.slice(0, text.length - last.length).trimEnd(), links: found };
  let n = 0;
  const marked = text.replace(ADDRESS, () => `[${++n}]`);
  return { text: marked, links: found.map((link, i) => `[${i + 1}] ${link}`) };
}

const INDENT = "  ";
const SYMBOL: Partial<Record<Tone, (colour: boolean) => string>> = {
  ok: (colour) => green("✔", colour),
  warn: (colour) => bold("!", colour),
  fail: (colour) => red("✖", colour),
};

/** The printed lines for one said line. */
export function render(line: string, tone: Tone, colour: boolean): string[] {
  if (tone === "link") return [`${INDENT}${INDENT}${underline(line, colour)}`];
  if (tone === "title") return [bold(line, colour)];
  if (tone === "step") return ["", bold(line, colour)];
  const { text, links } = liftLinks(line);
  const below = links.map((link) => `${INDENT}${INDENT}${underline(link, colour)}`);
  if (text === "") return below;
  const symbol = SYMBOL[tone];
  const body = tone === "note" ? dim(text, colour) : tone === "fail" ? red(text, colour) : text;
  // A line with its own line breaks (wrangler's output in an error) keeps them, indented to match.
  const lines = body.split("\n");
  const first = symbol === undefined ? `${INDENT}${lines[0]}` : `${INDENT}${symbol(colour)} ${lines[0]}`;
  const rest = lines.slice(1).map((more) => `${INDENT}${symbol === undefined ? "" : "  "}${more}`);
  return [first, ...rest, ...below];
}

/** A question as it's asked: marked, so it stands out from the lines around it. */
export function question(text: string, colour: boolean): string {
  return text === "" ? "" : `${INDENT}${bold("?", colour)} ${bold(text, colour)}`;
}

/** The spinner's frames. */
export const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const FRAME_MS = 80;

/** The marker a status line shows where motion is off. */
export const STILL = "…";

/** Whether the spinner may move: not where NO_COLOR, TERM=dumb or CI asks for plain output. */
export function motionOn(env: NodeJS.ProcessEnv): boolean {
  return (env.NO_COLOR ?? "") === "" && env.TERM !== "dumb" && (env.CI ?? "") === "";
}

/** Where a terminal is written: tests give their own. */
export interface Screen {
  readonly write: (text: string) => void;
  /** Whether it's a terminal, so a line can be redrawn in place. */
  readonly isTTY: boolean;
  readonly colour: boolean;
  /** Whether the spinner moves; a fixed marker when not. */
  readonly motion: boolean;
  /** How many columns wide it is, so a status line fits on one line. */
  readonly columns: () => number;
}

/** Says lines and runs status lines on a screen, keeping a running status line below what's said. */
export function terminal(screen: Screen): { readonly say: Say; readonly status: StartStatus } {
  let active: { text: string; frame: number } | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const clear = `\r${ESC}[2K`;
  const draw = () => {
    if (active === undefined) return;
    const frame = screen.motion ? (FRAMES[active.frame % FRAMES.length] ?? "") : STILL;
    // Cut to fit: a line that wrapped couldn't be redrawn in place.
    const room = Math.max(10, screen.columns() - INDENT.length - 3);
    const text = [...active.text].length > room ? `${[...active.text].slice(0, room - 1).join("")}…` : active.text;
    screen.write(`${clear}${INDENT}${bold(frame, screen.colour)} ${text}`);
  };
  const say: Say = (line, tone = "plain") => {
    if (active !== undefined && screen.isTTY) screen.write(clear);
    for (const printed of render(printable(line), tone, screen.colour)) screen.write(`${printed}\n`);
    if (screen.isTTY) draw();
  };
  const status: StartStatus = (shown) => {
    const text = printable(shown);
    if (!screen.isTTY) {
      let last = text;
      say(text, "note");
      return {
        update: (shown) => {
          const next = printable(shown);
          if (next !== last) say(next, "note");
          last = next;
        },
        stop: () => {},
      };
    }
    // One at a time: a new one takes over the line.
    if (timer !== undefined) clearInterval(timer);
    const mine = { text, frame: 0 };
    active = mine;
    draw();
    if (screen.motion) {
      timer = setInterval(() => {
        mine.frame++;
        draw();
      }, FRAME_MS);
      timer.unref?.();
    }
    return {
      update: (shown) => {
        if (active !== mine) return;
        mine.text = printable(shown);
        draw();
      },
      stop: () => {
        if (active !== mine) return;
        if (timer !== undefined) clearInterval(timer);
        timer = undefined;
        active = undefined;
        screen.write(clear);
      },
    };
  };
  return { say, status };
}

/** Runs a part with a status line showing, stopping it however the part ends. */
export async function withStatus<T>(
  start: StartStatus,
  text: string,
  part: (status: Status) => Promise<T>,
): Promise<T> {
  const status = start(text);
  try {
    return await part(status);
  } finally {
    status.stop();
  }
}
