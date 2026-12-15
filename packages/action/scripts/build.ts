// Builds the Action bundle, dist/index.js, and the license notices of the third-party code inside it,
// dist/THIRD-PARTY-LICENSES.txt: each bundled npm package, each vendored file listed in VENDORED, and each inlined part
// listed in INLINED. It first builds the dashboard (packages/dashboard/scripts/build.ts) into dist/dashboard/, with its
// own THIRD-PARTY-LICENSES.txt (the npm packages and vendored files bundled into its scripts, the inlined HarfBuzz
// wasm, the fonts in fonts.css and fonts/, and the credits of the language logos in logos/), and
// writes each dashboard file's SHA-256 to src/dashboard-files.json, which the bundle carries: a run publishes the
// dashboard and skips the leak test only for files that match it exactly (src/dashboard.ts). It also writes each
// language's logo file to src/dashboard-logos.json, by which a run publishes only its data file's languages' logos. CI
// runs it and fails if dist/ or src/dashboard-files.json differs from what's committed; a stale
// src/dashboard-logos.json fails dashboard.test.ts instead.
//
// Usage: bun run build (from the repo root)

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { buildDashboard, dashboardFonts, TAILWIND } from "../../dashboard/scripts/build.ts";
import { shippedFontFamilies } from "../../dashboard/scripts/bundle.ts";
import { INLINED, packageNotice, packageNotices, VENDORED } from "./notices.ts";

const DIST = "packages/action/dist";

const RULE = `\n${"-".repeat(80)}\n\n`;

/**
 * The notices for a bundle's text: each npm package Bun marks with a `// <path>` module comment, each VENDORED file and
 * each INLINED module found in it. A VENDORED file meant for this bundle (`which`) but missing from it stops the build,
 * so a stale list is caught; the dashboard's bundle may also hold some of the Action's.
 */
function noticesOf(
  bundle: string,
  which: "action" | "dashboard",
): { readonly parts: string[]; readonly packages: number } {
  // The repo's own modules are under packages/ or tokens/; anything else that isn't a package has no notice here.
  const { notices, packages } = packageNotices(bundle, (path) => /^(packages|tokens)\//.test(path));
  // A vendored file shows up in the bundle as its own `// <path>` module comment.
  const vendored = VENDORED.filter((v) => {
    const found = bundle.includes(`\n// ${v.file}\n`);
    if (!found && (v.dashboard === true) === (which === "dashboard")) {
      console.error(`${v.file} isn't in the bundle: remove it from VENDORED, or check Bun's module comments.`);
      process.exit(1);
    }
    return found;
  }).map((v) => `${v.name} (${v.file})\n\n${readFileSync(v.license, "utf8").trim()}\n`);
  // Modules that share a license file share one notice, naming each, so the same text isn't written twice.
  const inlinedByLicense = new Map<string, (typeof INLINED)[number][]>();
  for (const i of INLINED.filter((i) => bundle.includes(`\n// ${i.module}\n`))) {
    inlinedByLicense.set(i.license, [...(inlinedByLicense.get(i.license) ?? []), i]);
  }
  const inlined = [...inlinedByLicense].map(
    ([license, items]) =>
      `${items.map((i) => `${i.name} (inlined into ${i.module})`).join("\n")}\n\n${readFileSync(license, "utf8").trim()}\n`,
  );
  // Inlined wasm starts with its magic bytes, "AGFzbQ" in base64: if the bundle holds some but no INLINED module was
  // found, Bun's module comments changed and a notice would be left out.
  if (bundle.includes("AGFzbQ") && inlined.length === 0) {
    console.error("The bundle holds inlined wasm but no INLINED module: check Bun's module comments.");
    process.exit(1);
  }
  return { parts: [...notices, ...vendored, ...inlined], packages };
}

// The dashboard first, since the bundle carries its files' SHA-256s.
const DASHBOARD = join(DIST, "dashboard");
const dashboard = await buildDashboard();
const dashboardNotices = noticesOf(dashboard.unminified, "dashboard");
const fonts = dashboardFonts().map(
  ({ family, file, license }) =>
    `${family} (${relative(".", file).replaceAll("\\", "/")}), embedded unchanged in fonts.css\n\n${readFileSync(license, "utf8").trim()}\n`,
);
// The Card studio's fonts (fonts/<sha256>.txt): every family render-cards ships, unchanged, each with its license.
const studioFonts = shippedFontFamilies().map(
  ({ family, license }) =>
    // IBM Plex's license files have Windows line endings: as LF, the notices match byte for byte however git checks
    // them out (.gitattributes keeps dist/dashboard/ on LF), so their recorded SHA-256 holds.
    `${family} (${relative(".", dirname(license)).replaceAll("\\", "/")}/), in fonts/ as base64, unchanged, for the Card studio\n\n${readFileSync(license, "utf8").replaceAll("\r\n", "\n").trim()}\n`,
);
const dashboardFiles = new Map(dashboard.files);
dashboardFiles.set(
  "THIRD-PARTY-LICENSES.txt",
  [
    "Third-party code and fonts in the dashboard's files, with each part's license.\n",
    ...dashboardNotices.parts,
    packageNotice(TAILWIND, "its reset and utility rules compiled into app.css"),
    ...fonts,
    ...studioFonts,
  ].join(RULE),
);
rmSync(DASHBOARD, { recursive: true, force: true });
mkdirSync(DASHBOARD, { recursive: true });
const hashes: Record<string, string> = {};
for (const [name, text] of [...dashboardFiles].sort(([a], [b]) => a.localeCompare(b))) {
  mkdirSync(dirname(join(DASHBOARD, name)), { recursive: true });
  writeFileSync(join(DASHBOARD, name), text);
  hashes[name] = createHash("sha256").update(text).digest("hex");
}
writeFileSync("packages/action/src/dashboard-files.json", `${JSON.stringify(hashes, null, 2)}\n`);
// Each language's logo file in dist/dashboard/logos/, so a run publishes only its data file's languages' (dashboard.ts).
writeFileSync("packages/action/src/dashboard-logos.json", `${JSON.stringify(dashboard.logos, null, 2)}\n`);

const result = await Bun.build({
  entrypoints: ["packages/action/src/entry.ts"],
  target: "node",
  format: "esm",
  outdir: DIST,
  naming: "index.js",
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const bundle = readFileSync(join(DIST, "index.js"), "utf8");
const indexNotices = noticesOf(bundle, "action");
const header = "Third-party code bundled into dist/index.js, with each part's license.\n";
writeFileSync(join(DIST, "THIRD-PARTY-LICENSES.txt"), [header, ...indexNotices.parts].join(RULE));
console.log(
  `Built ${DIST}/index.js with ${indexNotices.packages} package(s), and ${DASHBOARD}/ with ${dashboardFiles.size} file(s) and ${dashboardNotices.packages} package(s).`,
);
