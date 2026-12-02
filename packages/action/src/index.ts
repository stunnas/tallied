// The action package's entry for other code: dist/index.js runs entry.ts instead.
export { main } from "./main.ts";
export { DATA_FILE_PATH } from "./paths.ts";
export { type ReadRunInput, type ReadRunResult, readRun } from "./read-run.ts";
export { BRANCH, type WriteInput, type WriteResult, writeBranch } from "./write-branch.ts";
