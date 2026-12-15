// Builds the command's bundle, dist/index.js: one file for Node, with the template inlined (src/template.ts), the
// sign-in Worker's source and the wrangler project's package.json and lockfile carried as text (src/carried.ts), and,
// of this repo's packages' code, only core's pages-site, read-config, read-data-file and widening modules and what
// they import (with yaml and typebox). It also writes dist/THIRD-PARTY-LICENSES.txt, the license notices of the third-party code in the bundle: each
// npm package Bun bundles (scripts/notices.ts, shared with the Action's build) and GitHub Linguist's language list,
// which core's data-file reader carries. A module that's neither a package nor the bundle's own stops the build, so
// nothing ships uncredited. dist/ isn't committed: build it with this script.
//
// Usage: bun packages/create-tallied/scripts/build.ts (from the repo root)

import { readFileSync, writeFileSync } from "node:fs";
import { packageNotices } from "../../action/scripts/notices.ts";
import { WORKER_SOURCE } from "../src/carried.ts";

const result = await Bun.build({
  entrypoints: ["packages/create-tallied/src/index.ts"],
  outdir: "packages/create-tallied/dist",
  target: "node",
  format: "esm",
  banner: "#!/usr/bin/env node",
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
for (const output of result.outputs) console.log(`Built ${output.path}`);

const bundle = readFileSync("packages/create-tallied/dist/index.js", "utf8");
// The bundle's own modules: this repo's packages and the template. The sign-in Worker's source is carried as text, so
// its own `// word` comment lines read like module comments and are its own too.
const workerLines = new Set([...WORKER_SOURCE.matchAll(/^\/\/ (\S+)$/gm)].map((m) => m[1]));
const { notices, packages } = packageNotices(
  bundle,
  (path) => /^(packages|template)\//.test(path) || workerLines.has(path),
);
/** Third-party files kept in this repo that the bundle may hold, each with the license file that covers it. */
const VENDORED = [
  {
    file: "packages/core/src/languages/linguist-languages.json",
    name: "GitHub Linguist language data",
    license: "packages/core/src/languages/LINGUIST-LICENSE",
  },
];
const vendored = VENDORED.filter((v) => bundle.includes(`\n// ${v.file}\n`)).map(
  (v) => `${v.name} (${v.file})\n\n${readFileSync(v.license, "utf8").trim()}\n`,
);
writeFileSync(
  "packages/create-tallied/dist/THIRD-PARTY-LICENSES.txt",
  ["Third-party code bundled into dist/index.js, with each part's license.\n", ...notices, ...vendored].join(
    `\n${"-".repeat(80)}\n\n`,
  ),
);
console.log(`Wrote its license notices: ${packages} package(s) and ${vendored.length} vendored file(s).`);
