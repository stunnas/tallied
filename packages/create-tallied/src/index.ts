// What the command's bundle runs: main, with the real terminal and gh. The bundle carries its own `#!/usr/bin/env node`.
import { main, realIo } from "./main.ts";

main(process.argv.slice(2), realIo()).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `Tallied's setup stopped on an unexpected error: ${message}\nCheck \`gh auth status\` and your connection, then run this again; nothing done so far is undone.\n`,
    );
    process.exitCode = 1;
  },
);
