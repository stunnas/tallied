// What the command's bundle runs: main, with the real terminal and gh. The bundle carries its own `#!/usr/bin/env node`.
import { main, realIo } from "./main.ts";

main(process.argv.slice(2), realIo()).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(
      `Tallied's setup stopped on an unexpected error: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  },
);
