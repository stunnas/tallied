// A Bun macro: Bun runs it when it bundles or loads subset.ts, and puts the string it returns in place of the call, so
// the built Action carries HarfBuzz's subsetter inline and needs no file beside it. It runs only on Tallied's own
// machines and CI, never in a user's run.
//
// The wasm comes from the pinned harfbuzzjs package; its SHA-256 is pinned here too, so a changed file in an install
// stops the build instead of reaching a card.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** SHA-256 of harfbuzzjs 1.6.4's dist/harfbuzz-subset.wasm. Update it with the package, after checking the release. */
export const HARFBUZZ_SUBSET_SHA256 = "62415fe6bad92ef16f3e5d2dbed6c66a4adec7f5a59c6d27084811c92cce1ba5";

/** HarfBuzz's subsetter as base64, checked against its pinned hash. */
export function harfbuzzSubsetWasm(): string {
  const bytes = readFileSync(fileURLToPath(import.meta.resolve("harfbuzzjs/dist/harfbuzz-subset.wasm")));
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== HARFBUZZ_SUBSET_SHA256) {
    // Bun reports a macro's thrown error only as an exception it can't convert, so the reason is printed first.
    const message = `harfbuzz-subset.wasm has SHA-256 ${hash}, not the pinned ${HARFBUZZ_SUBSET_SHA256}`;
    console.error(message);
    throw new Error(message);
  }
  return bytes.toString("base64");
}
