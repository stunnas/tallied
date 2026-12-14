// What the command's bundle runs: main, with the real terminal and gh. The bundle carries its own `#!/usr/bin/env node`.
import { main, realIo } from "./main.ts";

main(process.argv.slice(2), realIo()).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `Tallied's setup stopped on an unexpected error: ${message}\nNothing done so far is undone; please report this at https://github.com/stunnas/tallied/issues.\n`,
    );
    process.exitCode = 1;
  },
);
