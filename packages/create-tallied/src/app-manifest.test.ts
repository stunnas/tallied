import { describe, expect, test } from "bun:test";
import { awaitInstall, type InstallSpec } from "./app-manifest.ts";
import { FakeGitHub } from "./fake-github.ts";

/** A wait that ends only when its signal does: so a check can happen again only because Enter was pressed. */
const untilNudged = (_ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted === true) return resolve();
    signal?.addEventListener("abort", () => resolve(), { once: true });
  });

/** A terminal where nothing is typed until `press` answers its question, then nothing more. */
function keys() {
  let answer: (value: string | undefined) => void = () => {};
  let presses = 0;
  return {
    press: (text: string) => answer(text),
    ask: (_question: string, signal?: AbortSignal) =>
      new Promise<string | undefined>((resolve) => {
        answer = (value) => {
          presses++;
          resolve(value);
        };
        signal?.addEventListener("abort", () => resolve(undefined), { once: true });
      }),
    presses: () => presses,
  };
}

function io(ask: (question: string, signal?: AbortSignal) => Promise<string | undefined>) {
  const lines: string[] = [];
  return {
    lines,
    io: {
      api: new FakeGitHub().api,
      say: (line: string) => lines.push(line),
      open: async () => {},
      page: { start: () => Promise.reject(new Error("not used")) },
      ask,
      wait: untilNudged,
    },
  };
}

const spec = (check: () => Promise<string | undefined>): InstallSpec => ({
  url: "https://github.com/apps/x/installations/new",
  intro: "Install it.",
  check,
  done: "Installed.",
  reminder: "Install it later.",
});

describe("awaitInstall", () => {
  test("Enter checks at once, without waiting out the pause", async () => {
    const k = keys();
    let checks = 0;
    const t = io(k.ask);
    const pending = awaitInstall(
      t.io,
      spec(async () => (++checks >= 2 ? undefined : "Not yet.")),
    );
    // The first check has run and the pause has begun: only Enter can end it.
    await new Promise((resolve) => setImmediate(resolve));
    expect(checks).toBe(1);
    k.press("");
    expect(await pending).toBe(true);
    expect(checks).toBe(2);
    expect(t.lines).toContain("Installed.");
  });

  test("Enter pressed while a check is running still skips the next pause", async () => {
    const k = keys();
    let checks = 0;
    const t = io(k.ask);
    const installed = await awaitInstall(
      t.io,
      spec(async () => {
        checks++;
        if (checks === 1) k.press("");
        return checks >= 2 ? undefined : "Not yet.";
      }),
    );
    expect(installed).toBe(true);
    expect(checks).toBe(2);
  });

  test("skip ends the wait, saying where to install it", async () => {
    const t = io(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return "skip";
    });
    expect(
      await awaitInstall(
        t.io,
        spec(async () => "Not yet."),
      ),
    ).toBe(false);
    expect(t.lines).toContain("Install it later.");
  });

  test("once it's installed, the question is stopped", async () => {
    let stopped = false;
    const t = io(
      (_question, signal) =>
        new Promise((resolve) =>
          signal?.addEventListener(
            "abort",
            () => {
              stopped = true;
              resolve(undefined);
            },
            { once: true },
          ),
        ),
    );
    expect(
      await awaitInstall(
        t.io,
        spec(async () => undefined),
      ),
    ).toBe(true);
    expect(stopped).toBe(true);
  });
});
