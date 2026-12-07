import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { sha256Hex } from "./digest.ts";

test("sha256Hex gives what Node's createHash gives, from bytes in any buffer or an ArrayBuffer", async () => {
  const text = new TextEncoder().encode("tallied");
  const want = createHash("sha256").update(text).digest("hex");
  expect(await sha256Hex(text)).toBe(want);
  // A view into a larger buffer: only its own bytes count.
  const padded = new Uint8Array([9, ...text, 9]);
  expect(await sha256Hex(padded.subarray(1, -1))).toBe(want);
  expect(await sha256Hex(text.buffer)).toBe(want);
  expect(await sha256Hex(new Uint8Array(0))).toBe(createHash("sha256").digest("hex"));
});
