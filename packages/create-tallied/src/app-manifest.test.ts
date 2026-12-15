import { describe, expect, test } from "bun:test";
import { awaitInstall, type InstallSpec, type Key } from "./app-manifest.ts";
import { FakeGitHub, loggedStatus, type Statuses } from "./fake-github.ts";

/** A wait that ends only when its signal does: so a check can happen again only because Enter was pressed. */
const untilNudged = (_ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted === true) return resolve();
    signal?.addEventListener("abort", () => resolve(), { once: true });
  });

/** A terminal where no key is pressed until `press` gives one, then nothing more. */
function keys() {
  let answer: (value: "check" | "skip" | undefined) => void = () => {};
  let presses = 0;
  return {
    press: (value: "check" | "skip") => answer(value),
    key: (signal: AbortSignal) =>
      new Promise<"check" | "skip" | undefined>((resolve) => {
        answer = (value) => {
          presses++;
          resolve(value);
        };
        signal.addEventListener("abort", () => resolve(undefined), { once: true });
      }),
    presses: () => presses,
  };
}

function io(key: Key, opened: string[] = []) {
  const lines: string[] = [];
  const statuses: Statuses = { running: 0 };
  return {
    lines,
    opened,
    statuses,
    io: {
      api: new FakeGitHub().api,
      say: (line: string) => lines.push(line),
      open: async (url: string) => {
        opened.push(url);
      },
      page: { start: () => Promise.reject(new Error("not used")) },
      key,
      wait: untilNudged,
      status: loggedStatus(lines, statuses),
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
    const t = io(k.key);
    const pending = awaitInstall(
      t.io,
      spec(async () => (++checks >= 2 ? undefined : "Not yet.")),
    );
    // The first check has run and the pause has begun: only Enter can end it.
    await new Promise((resolve) => setImmediate(resolve));
    expect(checks).toBe(1);
    k.press("check");
    expect(await pending).toBe(true);
    expect(checks).toBe(2);
    // The key is answered: the status says it's checking, as raw mode echoes nothing.
    expect(t.lines).toEqual([
      "Install it.",
      "If your browser doesn't open, go to:",
      "https://github.com/apps/x/installations/new",
      "Press Enter to check now, or s to skip.",
      "Waiting for you to click Install on GitHub",
      "Checking now",
      "Installed.",
    ]);
    expect(t.statuses.running).toBe(0);
  });

  test("Enter pressed while a check is running still skips the next pause", async () => {
    const k = keys();
    let checks = 0;
    const t = io(k.key);
    const installed = await awaitInstall(
      t.io,
      spec(async () => {
        checks++;
        if (checks === 1) k.press("check");
        return checks >= 2 ? undefined : "Not yet.";
      }),
    );
    expect(installed).toBe(true);
    expect(checks).toBe(2);
  });

  test("skip ends the wait, saying where to install it", async () => {
    const t = io(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return "skip" as const;
    });
    expect(
      await awaitInstall(
        t.io,
        spec(async () => "Not yet."),
      ),
    ).toBe(false);
    expect(t.lines).toContain("Install it later.");
  });

  test("once it's installed, the key read is stopped", async () => {
    let stopped = false;
    const t = io(
      (signal) =>
        new Promise((resolve) =>
          signal.addEventListener(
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

  test("opens the install page, unless the browser is already on it", async () => {
    const fresh = io(async () => undefined);
    await awaitInstall(
      fresh.io,
      spec(async () => undefined),
    );
    expect(fresh.opened).toEqual(["https://github.com/apps/x/installations/new"]);
    const already = io(async () => undefined);
    await awaitInstall(already.io, { ...spec(async () => undefined), opened: true });
    expect(already.opened).toEqual([]);
    expect(already.lines).toContain("https://github.com/apps/x/installations/new");
  });

  test("says a problem when it changes, from the second check on, and where it couldn't check", async () => {
    const k = keys();
    const t = io(k.key);
    const found = ["First.", "Second.", "Second."];
    let checks = 0;
    const pending = awaitInstall(
      t.io,
      spec(async () => {
        checks++;
        if (checks > found.length) throw new Error("offline");
        return found[checks - 1];
      }),
    );
    for (let i = 0; i < found.length; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      k.press("check");
    }
    expect(await pending).toBe(false);
    expect(t.lines).not.toContain("First.");
    expect(t.lines.filter((line) => line === "Second.")).toHaveLength(1);
    expect(t.lines).toContain("Where it's installed couldn't be checked from here.");
    expect(t.lines).toContain("Install it later.");
    // After a problem is said, the status says it keeps checking; a check that throws still stops it.
    expect(t.lines).toContain("Checking again every few seconds");
    expect(t.statuses.running).toBe(0);
  });
});
