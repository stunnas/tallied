import { describe, expect, test } from "bun:test";
import { readDataFile, SCHEMA_VERSION } from "@tallied/core";
import { cardProblems, DATA_FILE_PATH, leakProblem, readRun, toSeconds } from "./read-run.ts";

const NOW = new Date("2026-12-02T06:00:00.123Z");

function config(extra = ""): string {
  return [
    `schemaVersion: ${SCHEMA_VERSION}`,
    "sources:",
    "  - label: s1",
    "    kind: github",
    "    secret: TALLIED_SOURCE_1",
    extra,
  ].join("\n");
}

const run = (configText: string, extra: { maxDataFileBytes?: number } = {}) =>
  readRun({ configText, configName: "stats/tallied.yml", now: NOW, talliedOwner: "octo-cat", ...extra });

describe("readRun", () => {
  test("a valid config gives one compact data file that the data-file reader accepts", () => {
    const result = run(config());
    if (!result.ok) throw new Error(result.problems.join("\n"));
    expect(result.files.map((f) => f.path)).toEqual([DATA_FILE_PATH]);
    const text = result.files[0]?.text ?? "";
    const read = readDataFile(text);
    expect(read.ok && read.value.generatedAt).toBe("2026-12-02T06:00:00Z");
    expect(text.split("\n")).toHaveLength(2);
    expect(text.endsWith("}\n")).toBe(true);
  });

  test("the configured time zone is the data file's", () => {
    const result = run(config("timezone: Europe/Berlin"));
    expect(result.ok && JSON.parse(result.files[0]?.text ?? "{}").timezone).toBe("Europe/Berlin");
  });

  test("an invalid config stops the run and names the file and place, not the value", () => {
    const result = run(config().replace("label: s1", "label: acme-client"));
    expect(result).toEqual({ ok: false, problems: [expect.stringContaining("stats/tallied.yml /sources/0/label")] });
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a config that isn't YAML stops the run without echoing the text", () => {
    const result = run("sources: [acme-client");
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems.join("\n")).not.toContain("acme-client");
  });

  test("a data file over the size limit stops the run, and what was collected still comes back for masking", () => {
    const result = run(config(), { maxDataFileBytes: 10 });
    expect(result.ok).toBe(false);
    expect(result.ok || result.problems).toEqual([
      expect.stringMatching(/^tallied\.json is \d+ bytes, over the 10-byte/),
    ]);
    expect(result.ok || result.collected?.repos).toEqual([]);
  });
});

describe("problem messages name the rule and place, never the matched text", () => {
  test("a text violation gives its line; a shape violation gives its path", () => {
    expect(leakProblem({ rule: "private-repo-name", path: "cards/a.svg", line: 12 })).toBe(
      "Leak test: private-repo-name in cards/a.svg:12",
    );
    expect(leakProblem({ rule: "row-not-opted-in", path: "/repos/2" })).toBe("Leak test: row-not-opted-in in /repos/2");
  });

  test("a card that breaks the allow-list gives the rule and line, and other files aren't card-checked", () => {
    const card = '<svg xmlns="http://www.w3.org/2000/svg">\n<script>acme-client</script>\n</svg>';
    const problems = cardProblems({ path: "cards/a.svg", text: card });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => /^Card check: [a-z-]+ in cards\/a\.svg:\d+$/.test(p))).toBe(true);
    expect(problems.join("\n")).not.toContain("acme-client");
    expect(cardProblems({ path: "tallied.json", text: card })).toEqual([]);
  });
});

describe("toSeconds", () => {
  test("drops milliseconds and keeps UTC", () => {
    expect(toSeconds(NOW)).toBe("2026-12-02T06:00:00Z");
  });
});
