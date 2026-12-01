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
  test("no package source imports TypeBox's compiler or schema engine, by any path", async () => {
    const root = join(import.meta.dir, "..", "..", "..");
    const offenders: string[] = [];
    for await (const path of new Bun.Glob("*/src/**/*.{ts,tsx}").scan({ cwd: root })) {
      const text = await Bun.file(join(root, path)).text();
      if (/["']typebox\/(compile|schema)(\/[^"']*)?["']/.test(text)) offenders.push(path);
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
    expect(schemaIssues(ConfigSchema, { schemaVersion: "0.1.0", sources: [] }).length).toBeGreaterThan(0);
    expect(schemaIssues(DataFileSchema, {}).length).toBeGreaterThan(0);
  });
});
