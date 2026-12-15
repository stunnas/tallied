import { describe, expect, test } from "bun:test";
import { FRAMES, liftLinks, motionOn, question, render, type Screen, STILL, terminal } from "./ui.ts";

const ESC = "\u001b";

describe("liftLinks", () => {
  test("an address ending the line after a colon moves down as it is", () => {
    expect(liftLinks("Published: https://octo-cat.github.io/stats/")).toEqual({
      text: "Published:",
      links: ["https://octo-cat.github.io/stats/"],
    });
  });

  test("addresses mid-sentence are marked in order and listed below, without the punctuation after them", () => {
    expect(liftLinks("Open the run (https://a.example/run/1) and https://b.example/x, then retry.")).toEqual({
      text: "Open the run ([1]) and [2], then retry.",
      links: ["[1] https://a.example/run/1", "[2] https://b.example/x"],
    });
  });

  test("an address that ends a sentence keeps its own characters, not the full stop", () => {
    expect(liftLinks("Go to https://github.com/settings/apps/x/advanced.").links).toEqual([
      "[1] https://github.com/settings/apps/x/advanced",
    ]);
  });

  test("a port and a query stay part of the address", () => {
    expect(liftLinks("Then: http://127.0.0.1:53932/callback?code=a&state=b").links).toEqual([
      "http://127.0.0.1:53932/callback?code=a&state=b",
    ]);
  });

  test("a line that is only an address, or has none, is left alone", () => {
    expect(liftLinks("https://x.example/")).toEqual({ text: "", links: ["https://x.example/"] });
    expect(liftLinks("Added tallied.yml.")).toEqual({ text: "Added tallied.yml.", links: [] });
  });
});

describe("render", () => {
  test("without colour: symbols and indents, no escape codes", () => {
    expect(render("Added README.md.", "ok", false)).toEqual(["  ✔ Added README.md."]);
    expect(render("Look at this.", "warn", false)).toEqual(["  ! Look at this."]);
    expect(render("It stopped.", "fail", false)).toEqual(["  ✖ It stopped."]);
    expect(render("[1/4] Your repo", "step", false)).toEqual(["", "[1/4] Your repo"]);
    expect(render("https://x.example/", "link", false)).toEqual(["    https://x.example/"]);
    expect(render("A side note.", "note", false)).toEqual(["  A side note."]);
    for (const tone of ["ok", "warn", "fail", "step", "link", "note", "title", "plain"] as const)
      for (const line of render("x https://x.example/ y", tone, false)) expect(line).not.toContain(ESC);
  });

  test("every address is on a line of its own, below the sentence", () => {
    expect(render("Started the run: https://github.com/o/r/actions/runs/1", "ok", false)).toEqual([
      "  ✔ Started the run:",
      "    https://github.com/o/r/actions/runs/1",
    ]);
  });

  test("a line with its own breaks keeps them, indented under its symbol", () => {
    expect(render("wrangler failed:\nline one\nline two", "fail", false)).toEqual([
      "  ✖ wrangler failed:",
      "    line one",
      "    line two",
    ]);
  });

  test("with colour: the symbol and text are styled, and every style is reset", () => {
    const [line] = render("Done.", "ok", true);
    expect(line).toContain(`${ESC}[32m✔${ESC}[0m`);
    const [failed] = render("Stopped.", "fail", true);
    expect(failed).toContain(`${ESC}[31mStopped.${ESC}[0m`);
  });

  test("with colour, nothing to act on is in a colour a light theme washes out: links underlined, warnings bold", () => {
    expect(render("https://x.example/", "link", true)).toEqual([`    ${ESC}[4mhttps://x.example/${ESC}[0m`]);
    const [warned, link] = render("Check it: https://x.example/", "warn", true);
    expect(warned).toBe(`  ${ESC}[1m!${ESC}[0m Check it:`);
    expect(link).toBe(`    ${ESC}[4mhttps://x.example/${ESC}[0m`);
    for (const tone of ["title", "step", "ok", "warn", "fail", "note", "link", "plain"] as const)
      for (const line of render("x https://x.example/", tone, true)) {
        expect(line).not.toContain(`${ESC}[33m`);
        expect(line).not.toContain(`${ESC}[36m`);
      }
  });

  test("an empty plain line prints nothing", () => {
    expect(render("", "plain", false)).toEqual([]);
  });

  test("questions are marked, and an empty one stays empty", () => {
    expect(question("Repo name (stats): ", false)).toBe("  ? Repo name (stats): ");
    expect(question("", true)).toBe("");
  });
});

/** A screen that records what's written to it. */
function screen(isTTY: boolean, columns = 80, motion = true): Screen & { readonly out: () => string } {
  let written = "";
  return {
    write: (text) => {
      written += text;
    },
    isTTY,
    colour: false,
    motion,
    columns: () => columns,
    out: () => written,
  };
}

describe("terminal", () => {
  test("what's said and shown can't steer the terminal: control sequences from outside text are dropped", () => {
    const s = screen(true);
    const t = terminal(s);
    const hostile = `Bad credentials${ESC}]8;;https://evil.example${ESC}\\click${ESC}]8;;${ESC}\\${ESC}]0;title\u0007${ESC}[2J`;
    t.say(`GitHub said: ${hostile}`, "fail");
    const status = t.status(`Waiting ${hostile}`);
    status.update(`Still ${hostile}`);
    status.stop();
    const out = s.out().replaceAll(`\r${ESC}[2K`, "");
    expect(out).not.toContain(`${ESC}]`);
    expect(out).not.toContain(`${ESC}[2J`);
    expect(out).not.toContain("\u0007");
    expect(out).toContain("GitHub said: Bad credentialsclick");
  });

  test("with motion off, the status shows a fixed marker, drawn again only when its text changes", async () => {
    const s = screen(true, 80, false);
    const t = terminal(s);
    const status = t.status("Waiting");
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(s.out()).toBe(`\r${ESC}[2K  ${STILL} Waiting`);
    status.update("Checking now");
    expect(s.out()).toEndWith(`\r${ESC}[2K  ${STILL} Checking now`);
    for (const frame of FRAMES) expect(s.out()).not.toContain(frame);
    status.stop();
  });

  test("motion is off where NO_COLOR, TERM=dumb or CI asks for plain output", () => {
    expect(motionOn({})).toBe(true);
    expect(motionOn({ TERM: "xterm-256color" })).toBe(true);
    expect(motionOn({ NO_COLOR: "1" })).toBe(false);
    expect(motionOn({ TERM: "dumb" })).toBe(false);
    expect(motionOn({ CI: "true" })).toBe(false);
    expect(motionOn({ NO_COLOR: "", CI: "" })).toBe(true);
  });

  test("outside a terminal, a status line is a plain line for each new text, and nothing is redrawn", () => {
    const s = screen(false);
    const t = terminal(s);
    const status = t.status("Waiting");
    status.update("Waiting");
    status.update("Still waiting");
    status.stop();
    t.say("Done.", "ok");
    expect(s.out()).toBe("  Waiting\n  Still waiting\n  ✔ Done.\n");
  });

  test("in a terminal, a status line is drawn in place and cleared when stopped", () => {
    const s = screen(true);
    const t = terminal(s);
    const status = t.status("Waiting");
    expect(s.out()).toBe(`\r${ESC}[2K  ${FRAMES[0]} Waiting`);
    status.stop();
    expect(s.out().endsWith(`\r${ESC}[2K`)).toBe(true);
    // A line said afterwards isn't followed by a redraw.
    t.say("Done.", "ok");
    expect(s.out().endsWith("  ✔ Done.\n")).toBe(true);
  });

  test("a line said while a status runs goes above it, and the status is drawn again below", () => {
    const s = screen(true);
    const t = terminal(s);
    const status = t.status("Waiting");
    t.say("It isn't installed yet.", "warn");
    expect(s.out().endsWith(`\r${ESC}[2K  ! It isn't installed yet.\n\r${ESC}[2K  ${FRAMES[0]} Waiting`)).toBe(true);
    status.stop();
  });

  test("a status line is cut to fit, so it never wraps", () => {
    const s = screen(true, 20);
    const t = terminal(s);
    const status = t.status("a".repeat(100));
    const drawn = s.out().split("\r").pop() ?? "";
    expect([...drawn.replace(`${ESC}[2K`, "")].length).toBeLessThanOrEqual(20);
    expect(drawn).toContain("…");
    status.stop();
  });

  test("a stopped status ignores updates, and a newer one takes over", () => {
    const s = screen(true);
    const t = terminal(s);
    const first = t.status("First");
    const second = t.status("Second");
    first.update("Ignored");
    first.stop();
    expect(s.out()).not.toContain("Ignored");
    second.stop();
  });
});
