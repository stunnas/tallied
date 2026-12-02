// What dist/index.js runs: the bundle's only top-level code.
import { main } from "./main.ts";
import { workflow } from "./workflow.ts";

const wf = workflow();
main(wf).catch((error: unknown) => wf.setFailed(error instanceof Error ? error.message : String(error)));
