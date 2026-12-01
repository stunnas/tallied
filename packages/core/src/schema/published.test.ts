import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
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

// TypeBox's compiler builds validators with `new Function`, which the dashboard's content policy blocks; Tallied
// validates only with the value checker, which interprets the schema.
describe("no compiled validators", () => {
  test("no package source imports TypeBox's compiler", async () => {
    const root = join(import.meta.dir, "..", "..", "..");
    const offenders: string[] = [];
    for await (const path of new Bun.Glob("*/src/**/*.{ts,tsx}").scan({ cwd: root })) {
      const text = await Bun.file(join(root, path)).text();
      if (/["']typebox\/(compile|schema)["']/.test(text)) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });
});
