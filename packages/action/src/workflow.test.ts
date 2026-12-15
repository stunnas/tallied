import { describe, expect, test } from "bun:test";
import { EOL } from "node:os";
import { escapeData, workflow } from "./workflow.ts";

function capture(env: Record<string, string> = {}) {
  const lines: string[] = [];
  const appended: [string, string][] = [];
  let failed = false;
  const wf = workflow(
    env,
    (text) => lines.push(text),
    () => {
      failed = true;
    },
    (path, text) => appended.push([path, text]),
  );
  return { wf, lines, appended, failed: () => failed };
}

describe("escapeData", () => {
  // The toolkit's own cases (@actions/core command tests): percent first, so an escape can't be double-read.
  test.each([
    ["percent %25 sign", "percent %2525 sign"],
    ["line\nbreak", "line%0Abreak"],
    ["carriage\rreturn", "carriage%0Dreturn"],
    ["%0A is text", "%250A is text"],
    ["::error::nope", "::error::nope"],
  ])("%j", (value, escaped) => {
    expect(escapeData(value)).toBe(escaped);
  });
});

describe("workflow", () => {
  test("setSecret writes one add-mask command, so a value with a newline can't start a second command", () => {
    const { wf, lines } = capture();
    wf.setSecret("acme/billing\n::stop-commands::x");
    expect(lines).toEqual([`::add-mask::acme/billing%0A::stop-commands::x${EOL}`]);
  });

  test("error escapes its message; info writes Tallied's own text as it is", () => {
    const { wf, lines } = capture();
    wf.error("100% broken\nsecond line");
    wf.info("Wrote 1 file.");
    expect(lines).toEqual([`::error::100%25 broken%0Asecond line${EOL}`, `Wrote 1 file.${EOL}`]);
  });

  test("warning escapes its message as error does", () => {
    const { wf, lines } = capture();
    wf.warning("50% there\n::error::forged");
    expect(lines).toEqual([`::warning::50%25 there%0A::error::forged${EOL}`]);
  });

  test("setFailed fails the step and logs the error", () => {
    const { wf, lines, failed } = capture();
    wf.setFailed("Nothing was written.");
    expect(failed()).toBe(true);
    expect(lines).toEqual([`::error::Nothing was written.${EOL}`]);
  });

  test("getInput reads INPUT_<NAME>, upper-cased with spaces as underscores, and trims it", () => {
    const { wf } = capture({ "INPUT_OUT-DIR": "  out  ", INPUT_MY_INPUT: "x" });
    expect(wf.getInput("out-dir")).toBe("out");
    expect(wf.getInput("my input")).toBe("x");
    expect(wf.getInput("missing")).toBe("");
  });

  test("appendSummary adds to the GITHUB_STEP_SUMMARY file, ending with a newline, and logs nothing", () => {
    const { wf, lines, appended } = capture({ GITHUB_STEP_SUMMARY: "/runner/summary.md" });
    wf.appendSummary("## Tallied");
    expect(appended).toEqual([["/runner/summary.md", "## Tallied\n"]]);
    expect(lines).toEqual([]);
  });

  test("appendSummary does nothing without a summary file", () => {
    const { wf, appended } = capture();
    wf.appendSummary("## Tallied");
    expect(appended).toEqual([]);
  });

  test("setOutput adds name=value to the GITHUB_OUTPUT file, and does nothing without one", () => {
    const { wf, appended, lines } = capture({ GITHUB_OUTPUT: "/runner/output" });
    wf.setOutput("due", "true");
    expect(appended).toEqual([["/runner/output", "due=true\n"]]);
    expect(lines).toEqual([]);
    const none = capture();
    none.wf.setOutput("due", "false");
    expect(none.appended).toEqual([]);
  });

  test("setOutput refuses a value or name that could start another output", () => {
    const { wf, appended } = capture({ GITHUB_OUTPUT: "/runner/output" });
    expect(() => wf.setOutput("due", "true\nother=x")).toThrow();
    expect(() => wf.setOutput("due", "true\r")).toThrow();
    expect(() => wf.setOutput("du=e", "true")).toThrow();
    expect(appended).toEqual([]);
  });

  test("a required input that's missing or blank throws", () => {
    const { wf } = capture({ INPUT_COMMAND: "   " });
    expect(() => wf.getInput("command", true)).toThrow("Input required and not supplied: command");
    expect(() => wf.getInput("config", true)).toThrow("Input required and not supplied: config");
  });
});
