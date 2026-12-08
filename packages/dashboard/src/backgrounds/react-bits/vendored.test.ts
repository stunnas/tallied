import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vendored from "./vendored.json" with { type: "json" };

const HEADER_END = "// @ts-nocheck\n";

test("each vendored file is upstream's byte for byte below its header, which names its source and license", () => {
  const files = Object.entries(vendored.files);
  expect(files.length).toBe(3);
  for (const [name, { from, bodySha256 }] of files) {
    const text = readFileSync(new URL(name, import.meta.url), "utf8");
    const header = text.slice(0, text.indexOf(HEADER_END) + HEADER_END.length);
    expect([name, header]).toEqual([name, expect.stringContaining(`commit ${vendored.commit}, ${from}`)]);
    expect([name, header]).toEqual([name, expect.stringContaining("MIT + Commons Clause (LICENSE.md")]);
    const body = text.slice(header.length);
    expect([name, createHash("sha256").update(body).digest("hex")]).toEqual([name, bodySha256]);
  }
  expect(readFileSync(new URL(vendored.license, import.meta.url), "utf8")).toStartWith(
    "MIT + Commons Clause License Condition v1.0",
  );
});
