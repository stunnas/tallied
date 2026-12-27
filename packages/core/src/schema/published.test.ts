import { afterEach, describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { ConfigSchema } from "./config.ts";
import { DataFileSchema } from "./data-file.ts";
import { schemaIssues } from "./issues.ts";
import { PUBLISHED_SCHEMAS, renderSchema, SCHEMAS_DIR } from "./published.ts";

describe("published schema files", () => {
  test.each(PUBLISHED_SCHEMAS.map((s) => [s.file, s] as const))(
    "%s matches its TypeBox source (run `bun run schemas` after changing a schema)",
    async (_, { file, schema }) => {
      expect(await Bun.file(join(SCHEMAS_DIR, file)).text()).toBe(renderSchema(schema));
    },
  );

  test("the folder holds only the published schemas", async () => {
    const files = (await readdir(SCHEMAS_DIR)).sort();
    expect(files).toEqual(PUBLISHED_SCHEMAS.map((s) => s.file).sort());
  });
});

// TypeBox's compiler builds validators with `new Function`, which a strict content policy blocks. Tallied validates
// only with the value checker, which interprets the schema.
describe("no generated code", () => {
  const compilerImport = /["']typebox\/(compile|schema)(\/[^"']*)?["']/;

  test("the import pattern catches the compiler and schema engine by any path and quote style", () => {
    for (const line of ['import "typebox/compile";', "import { Build } from 'typebox/schema/engine';"]) {
      expect(compilerImport.test(line)).toBe(true);
    }
    expect(compilerImport.test('import { Value } from "typebox/value";')).toBe(false);
  });

  test("no package source imports TypeBox's compiler or schema engine", async () => {
    const root = join(import.meta.dir, "..", "..", "..");
    const offenders: string[] = [];
    const sources = new Bun.Glob("*/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,svelte,astro,vue}");
    for await (const found of sources.scan({ cwd: root })) {
      const path = found.replaceAll("\\", "/"); // Windows separators, so the comparisons below hold everywhere
      if (path.includes("node_modules/") || path === "core/src/schema/published.test.ts") continue;
      if (compilerImport.test(await Bun.file(join(root, found)).text())) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });

  const realFunction = globalThis.Function;
  // biome-ignore lint/security/noGlobalEval: kept only to restore it after the test below blocks it; never called.
  const realEval = globalThis.eval;
  afterEach(() => {
    globalThis.Function = realFunction;
    globalThis.eval = realEval;
  });

  test("checking works with Function and eval blocked, as under a strict content policy", () => {
    const blocked = () => {
      throw new Error("code generation is blocked");
    };
    globalThis.Function = blocked as unknown as FunctionConstructor;
    globalThis.eval = blocked;
    const config = { schemaVersion: "0.13.0", sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }] };
    const dataFile = {
      schemaVersion: "0.13.0",
      generatedAt: "2026-12-01T06:00:00Z",
      timezone: "UTC",
      timezoneSet: false,
      settings: {
        sources: [],
        groups: [],
        privateGroups: [],
        anonymousRows: [],
        retiredNumbers: [],
        namedRepos: [],
        namedOwners: [],
        showCount: false,
        firstReviewTimes: false,
        splitCard: false,
        contributionsElsewhere: false,
      },
      repos: [],
      days: [],
      repoDays: [],
    };
    expect(schemaIssues(ConfigSchema, config)).toEqual([]);
    expect(schemaIssues(DataFileSchema, dataFile)).toEqual([]);
    expect(schemaIssues(ConfigSchema, { ...config, sources: [] }).length).toBeGreaterThan(0);
    expect(schemaIssues(DataFileSchema, {}).length).toBeGreaterThan(0);
  });
});
