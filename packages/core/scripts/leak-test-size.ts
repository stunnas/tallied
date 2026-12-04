// Times publish() and leakTest() at a real account's size, against the leak test's time budget, and checks the data
// file against the size its readers accept. Not part of `bun test`, because timings depend on the machine: run it by
// hand when the leak test or the data file grows, and whenever a source adds real data. Run it under Node too, the
// runtime the Action uses: `node packages/core/scripts/leak-test-size.ts` (Node 24 strips the types).
//
// Usage: bun packages/core/scripts/leak-test-size.ts [repos] [years]
// Defaults: 300 repos (half private, a quarter in a group) over 5 years, each active on about one day in four.

import {
  type CollectedDay,
  type CollectedRepo,
  leakTest,
  MAX_DATA_FILE_BYTES,
  publish,
  resolveConfig,
  SCHEMA_VERSION,
} from "../src/index.ts";

/**
 * The most the leak test may take at the default size. Measured on 2026-12-02 on an Apple-silicon laptop: 50 ms
 * under Bun 1.4.3 and 49 ms under Node 23.5. The budget is twenty times that, so a slower runner passes and a
 * regression that changes how the scan scales fails.
 */
const BUDGET_MS = 1_000;

function count(arg: string | undefined, fallback: number): number {
  const n = arg === undefined ? fallback : Number(arg);
  if (!Number.isInteger(n) || n < 1) {
    console.error(`Expected a whole number above 0, got ${JSON.stringify(arg)}.`);
    process.exit(1);
  }
  return n;
}

const repoCount = count(process.argv[2], 300);
const years = count(process.argv[3], 5);

const repos: CollectedRepo[] = Array.from({ length: repoCount }, (_, i) => ({
  id: `R_kgDO${String(i).padStart(6, "0")}`,
  databaseId: 100_000_000 + i,
  name: `owner${i % 7}/repo-${i}`,
  ownerId: `O_kgDOowner${i % 7}`,
  private: i % 2 === 1,
  groups: i % 4 === 1 ? ["Work"] : [],
}));

// A fixed-seed generator, so every run measures the same data.
let seed = 42;
const random = () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

const languages = ["TypeScript", "Rust", "Go", "Python", "CSS"];
const start = Date.UTC(2026 - years, 0, 1);
const days: CollectedDay[] = [];
for (let d = 0; d < years * 365; d++) {
  const date = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
  for (const repo of repos) {
    if (random() > 0.25) continue;
    const n = 1 + Math.floor(random() * 5);
    days.push({
      date,
      repo: repo.id,
      commits: n,
      prsOpened: 0,
      prsMerged: 0,
      reviews: 0,
      issuesOpened: 0,
      linesAdded: 40 * n,
      linesRemoved: 10 * n,
      importedAdded: 0,
      importedRemoved: 0,
      languages: [{ name: languages[n % languages.length] ?? "Other", added: 40 * n, removed: 10 * n }],
      commitHours: { [String(8 + (d % 10))]: n },
      commitTypes: n > 1 ? { feat: n - 1, fix: 1 } : { fix: 1 },
      commitSizes: [0, 0, n, 0, 0, 0],
      subjectLengths: [0, n, 0, 0, 0],
      // Every other repo-day, a PR opened and merged and a review given, to measure the PR flow fields.
      ...(n % 2 === 0
        ? {
            prsOpened: 1,
            prsMerged: 1,
            reviews: 1,
            prSizes: [0, 1, 0, 0, 0, 0],
            prMergeHours: { "2": 1 },
            prFirstReviewHours: { "1": 1 },
            reviewOutcomes: { approved: 1 },
            reviewResponseHours: { "1": 1 },
          }
        : {}),
      commitTimes: Array.from(
        { length: n },
        (_, i) => start + d * 86_400_000 + (8 + (d % 10)) * 3_600_000 + i * 900_000,
      ),
    });
  }
}

const config = resolveConfig({
  schemaVersion: SCHEMA_VERSION,
  sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
  groups: [{ label: "Work", sources: ["s1"] }],
  named: { repos: [repos[1]?.id ?? ""] },
  private: { anonymousRows: [{ id: repos[3]?.id ?? "", number: 1 }] },
});
const collected = { generatedAt: "2026-12-02T06:00:00Z", timezone: "UTC", repos, days };

const t0 = performance.now();
const dataFile = publish(collected, config);
// Compact, as the Action writes it.
const text = `${JSON.stringify(dataFile)}\n`;
const t1 = performance.now();
const violations = leakTest({
  collected,
  config,
  dataFile,
  files: [{ path: "tallied.json", text }],
  terms: { unnamedOwners: [], emails: ["me@example.com"] },
  talliedOwner: "owner0",
});
const t2 = performance.now();
// The same scan with one private repo's name planted at the end, to show it really reads the whole file.
const planted = repos.find((r) => r.private && r.id !== repos[1]?.id && r.id !== repos[3]?.id)?.name ?? "";
const caught = leakTest({
  collected,
  config,
  dataFile,
  files: [{ path: "tallied.json", text: `${text}\n${planted}` }],
  terms: { unnamedOwners: [], emails: ["me@example.com"] },
  talliedOwner: "owner0",
});

const bytes = new TextEncoder().encode(text).length;
const mib = (n: number) => (n / 1024 / 1024).toFixed(1);
console.log(`${repoCount} repos, ${years} years, ${days.length} repo-days`);
console.log(`data file: ${mib(bytes)} MiB (limit ${mib(MAX_DATA_FILE_BYTES)} MiB)`);
console.log(`publish: ${Math.round(t1 - t0)} ms; leak test: ${Math.round(t2 - t1)} ms (budget ${BUDGET_MS} ms)`);
if (violations.length > 0) {
  console.error(`The leak test found ${violations.length} violation(s) in generated data: the generator is wrong.`);
  process.exit(1);
}
if (!caught.some((v) => v.rule === "private-repo-name")) {
  console.error("The leak test missed a private repo name planted at the end of the file.");
  process.exit(1);
}
if (bytes > MAX_DATA_FILE_BYTES) {
  console.error("The data file is over the size its readers accept.");
  process.exit(1);
}
if (t2 - t1 > BUDGET_MS) {
  console.error("Over budget.");
  process.exit(1);
}
