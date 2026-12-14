// The sign-in Worker's source (packages/worker/src/worker.ts), carried in the command's bundle as text, so the Worker a
// setup deploys is the one released with it. It has no imports, so wrangler deploys the file as it is.

import source from "../../worker/src/worker.ts" with { type: "text" };

// TypeScript types a .ts import by the module it names; with `type: "text"` Bun gives the file's text instead.
export const WORKER_SOURCE: string = source as unknown as string;
