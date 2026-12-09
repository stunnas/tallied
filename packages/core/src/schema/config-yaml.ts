// How tallied.yml is parsed, by readConfig and by editConfig alike: YAML 1.2's core schema, no custom tags, no
// repeated keys and no merge keys. Frozen, so nothing that imports it can loosen the run's reader.
import type { DocumentOptions, ParseOptions, SchemaOptions } from "yaml";

export const CONFIG_YAML: Readonly<ParseOptions & DocumentOptions & SchemaOptions> = Object.freeze({
  version: "1.2",
  schema: "core",
  uniqueKeys: true,
  merge: false,
});
