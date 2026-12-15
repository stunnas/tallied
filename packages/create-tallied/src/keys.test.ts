import { describe, expect, test } from "bun:test";
import { type KeyInput, keyMeaning, readKey } from "./keys.ts";

describe("keyMeaning", () => {
  test("Enter checks, s and Ctrl-D skip, Ctrl-C interrupts, anything else is ignored", () => {
    expect(keyMeaning("\r")).toBe("check");
    expect(keyMeaning("\n")).toBe("check");
    expect(keyMeaning("s")).toBe("skip");
    expect(keyMeaning("S")).toBe("skip");
    expect(keyMeaning("\u0004")).toBe("skip");
    expect(keyMeaning("\u0003")).toBe("interrupt");
    expect(keyMeaning("x")).toBeUndefined();
    expect(keyMeaning("")).toBeUndefined();
    expect(keyMeaning("\u001b[A")).toBeUndefined();
  });

  test("a chunk of several keys means its first", () => {
    expect(keyMeaning("s\r")).toBe("skip");
    expect(keyMeaning("\r\n")).toBe("check");
    expect(keyMeaning("xs")).toBeUndefined();
  });
});

/** A terminal input that records its mode and listeners, and sends keys. */
function input(isTTY = true) {
  const listeners = new Set<(data: Buffer) => void>();
  const log: string[] = [];
  let raw = false;
  const fake: KeyInput & { send: (text: string) => void } = {
    isTTY,
    setRawMode: (on) => {
      raw = on;
      log.push(`raw ${on}`);
    },
    resume: () => log.push("resume"),
    pause: () => log.push("pause"),
    on: (_event, listener) => listeners.add(listener),
    removeListener: (_event, listener) => listeners.delete(listener),
    send: (text) => {
      for (const listener of [...listeners]) listener(Buffer.from(text, "utf8"));
    },
  };
  return { fake, log, listeners, raw: () => raw };
}

/** Lets the read's promise settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("readKey", () => {
  for (const [key, meaning] of [
    ["\r", "check"],
    ["s", "skip"],
  ] as const)
    test(`${JSON.stringify(key)}: ${meaning}, leaving raw mode off and no listener`, async () => {
      const t = input();
      const read = readKey(t.fake, new AbortController().signal, () => {});
      expect(t.raw()).toBe(true);
      t.fake.send(key);
      expect(await read).toBe(meaning);
      expect(t.raw()).toBe(false);
      expect(t.listeners.size).toBe(0);
      expect(t.log).toEqual(["raw true", "resume", "raw false", "pause"]);
    });

  test("an ignored key keeps it waiting, for the next", async () => {
    const t = input();
    let answer: string | undefined = "unset";
    const read = readKey(t.fake, new AbortController().signal, () => {}).then((a) => {
      answer = a;
    });
    t.fake.send("x");
    await settle();
    expect(answer).toBe("unset");
    expect(t.raw()).toBe(true);
    t.fake.send("\r");
    await read;
    expect(answer).toBe("check");
  });

  test("aborted: undefined, raw mode off, no listener", async () => {
    const t = input();
    const stop = new AbortController();
    const read = readKey(t.fake, stop.signal, () => {});
    stop.abort();
    expect(await read).toBeUndefined();
    expect(t.raw()).toBe(false);
    expect(t.listeners.size).toBe(0);
  });

  test("Ctrl-C: raw mode off first, then the interrupt", async () => {
    const t = input();
    const read = readKey(t.fake, new AbortController().signal, () => t.log.push(`interrupt (raw ${t.raw()})`));
    t.fake.send("\u0003");
    expect(await read).toBeUndefined();
    expect(t.log.at(-1)).toBe("interrupt (raw false)");
    expect(t.listeners.size).toBe(0);
  });

  test("no terminal, or already aborted: undefined without touching the input", async () => {
    const none = input(false);
    expect(await readKey(none.fake, new AbortController().signal, () => {})).toBeUndefined();
    expect(none.log).toEqual([]);
    const late = input();
    const stop = new AbortController();
    stop.abort();
    expect(await readKey(late.fake, stop.signal, () => {})).toBeUndefined();
    expect(late.log).toEqual([]);
  });
});
