// Builds the command's bundle, dist/index.js: one file for Node, with the template inlined (src/template.ts), the
// sign-in Worker's source and the wrangler project's package.json and lockfile carried as text (src/carried.ts), and,
// of this repo's packages' code, only core's pages-site, read-config and widening modules (and the yaml and typebox they
// use). dist/ isn't committed: build it with this script.
//
// Usage: bun packages/create-tallied/scripts/build.ts (from the repo root)

export {};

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
