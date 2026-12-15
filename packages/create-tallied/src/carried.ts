// What the command's bundle carries as text, so a setup uses exactly what was released with it:
// - the sign-in Worker's source (packages/worker/src/worker.ts), which has no imports, so wrangler deploys the file as
//   it is;
// - the npm project that pins wrangler (packages/create-tallied/wrangler): its package.json and the package-lock.json
//   that locks wrangler's whole tree, each package with its integrity hash.

import source from "../../worker/src/worker.ts" with { type: "text" };
import manifest from "../wrangler/package.json" with { type: "text" };
import lock from "../wrangler/package-lock.json" with { type: "text" };

// TypeScript types these imports by the modules they name; with `type: "text"` Bun gives each file's text instead.
export const WORKER_SOURCE: string = source as unknown as string;
export const WRANGLER_PACKAGE: string = manifest as unknown as string;
export const WRANGLER_LOCK: string = lock as unknown as string;
