// The published JSON Schema files, for editors to autocomplete tallied.yml from and for other sites to read
// tallied.json and cards/look.json by. They're exported from the TypeBox schemas, committed, and a test fails when a
// committed file drifts.
// Regenerate them with `bun run schemas`.
import { join } from "node:path";
import type { TSchema } from "typebox";
import { ConfigSchema } from "./config.ts";
import { DataFileSchema } from "./data-file.ts";
import { LookFileSchema } from "./look-file.ts";
import { SCHEMA_VERSION } from "./version.ts";

export const SCHEMAS_DIR = join(import.meta.dir, "..", "..", "schemas");

export const PUBLISHED_SCHEMAS: readonly { readonly file: string; readonly schema: TSchema }[] = [
  { file: "tallied-config.schema.json", schema: ConfigSchema },
  { file: "tallied.schema.json", schema: DataFileSchema },
  { file: "tallied-look.schema.json", schema: LookFileSchema },
];

/** The exact text of a published schema file. */
export function renderSchema(schema: TSchema): string {
  const document = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $comment: `Schema version ${SCHEMA_VERSION}. Generated from packages/core/src/schema; don't edit by hand.`,
    ...schema,
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

if (import.meta.main) {
  for (const { file, schema } of PUBLISHED_SCHEMAS) {
    await Bun.write(join(SCHEMAS_DIR, file), renderSchema(schema));
    console.log(`Wrote packages/core/schemas/${file}`);
  }
}
