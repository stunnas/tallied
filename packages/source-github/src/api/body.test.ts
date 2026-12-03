import { describe, expect, test } from "bun:test";
import { readCapped } from "./body.ts";

const stream = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
      controller.close();
    },
  });

describe("readCapped", () => {
  test("reads a body within the limit", async () => {
    expect(await readCapped(new Response(stream("ab", "cd")), 4)).toBe("abcd");
  });

  test("gives undefined for a body that passes the limit as it arrives", async () => {
    expect(await readCapped(new Response(stream("ab", "cde")), 4)).toBeUndefined();
  });

  test("gives undefined, without reading, for a declared length over the limit", async () => {
    const response = new Response(stream("ab"), { headers: { "content-length": "99" } });
    expect(await readCapped(response, 4)).toBeUndefined();
  });

  test("gives an empty string for an answer with no body", async () => {
    expect(await readCapped(new Response(null, { status: 204 }), 4)).toBe("");
  });

  test("throws when the body is cut off while it's read", async () => {
    const cut = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("ab"));
        controller.error(new Error("socket closed"));
      },
    });
    await expect(readCapped(new Response(cut), 4)).rejects.toThrow("socket closed");
  });
});
