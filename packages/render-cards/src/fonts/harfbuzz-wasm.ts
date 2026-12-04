// A Bun macro: Bun runs it when it bundles or loads subset.ts, and puts the string it returns in place of the call, so
// any bundle that includes subset.ts (the Action, once it renders cards) carries HarfBuzz's subsetter inline and needs
// no file beside it. It runs only on Tallied's own machines and CI, never in a user's run. That's also why harfbuzzjs
// is a runtime dependency although nothing imports it at run time: its code ships inside the bundle, and its license
// with it (HARFBUZZ-LICENSES.txt, through packages/action/scripts/build.ts).
//
// The wasm comes from the pinned harfbuzzjs package; its SHA-256 is pinned here too, so a changed file in an install
// stops the build instead of reaching a card.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * SHA-256 of harfbuzzjs 1.6.4's dist/harfbuzz-subset.wasm. When updating the package, take the new hash from the
 * tarball npm publishes (its integrity matches bun.lock), say so in the PR, and update HARFBUZZ-LICENSES.txt.
 */
export const HARFBUZZ_SUBSET_SHA256 = "62415fe6bad92ef16f3e5d2dbed6c66a4adec7f5a59c6d27084811c92cce1ba5";

/** Why `bytes` aren't the pinned wasm, or undefined when they are. */
export function wasmProblem(bytes: Uint8Array, pinned = HARFBUZZ_SUBSET_SHA256): string | undefined {
  const hash = createHash("sha256").update(bytes).digest("hex");
  return hash === pinned ? undefined : `harfbuzz-subset.wasm has SHA-256 ${hash}, not the pinned ${pinned}`;
}

/** HarfBuzz's subsetter as base64, checked against its pinned hash. */
export function harfbuzzSubsetWasm(): string {
  const bytes = readFileSync(fileURLToPath(import.meta.resolve("harfbuzzjs/dist/harfbuzz-subset.wasm")));
  const problem = wasmProblem(bytes);
  if (problem !== undefined) {
    // Bun reports a macro's thrown error only as an exception it can't convert, so the reason is printed first.
    console.error(problem);
    throw new Error(problem);
  }
  return bytes.toString("base64");
}
