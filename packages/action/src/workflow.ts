// The runner calls the Action makes. Three are workflow commands written to stdout: mask a value, log an error, and
// fail the step; logging a line writes it as it is. They match @actions/core's behavior for these calls (the same escaping, checked with its
// test cases), so the bundle doesn't carry the toolkit and the HTTP client it brings, and a value reaches the runner
// from this process's stdout, escaped, never through a shell. Reading an input reads its INPUT_* variable, as the
// toolkit does. Adding to the job summary appends Markdown to the GITHUB_STEP_SUMMARY file, and does nothing when
// there's no such file; setting an output appends `name=value` to the GITHUB_OUTPUT file, for values of one line.

import { appendFileSync } from "node:fs";
import { EOL } from "node:os";

export interface Workflow {
  /** A `with:` input, trimmed. A required input that's missing or blank throws. */
  getInput(name: string, required?: boolean): string;
  /** Tells the runner to mask the value in every later log line. */
  setSecret(value: string): void;
  info(message: string): void;
  /** A warning annotation: shown on the run, without failing the step. */
  warning(message: string): void;
  error(message: string): void;
  /** Logs the error and makes the step fail when the process exits. */
  setFailed(message: string): void;
  /** Appends Markdown to the job summary (the GITHUB_STEP_SUMMARY file). Without that file, it does nothing. */
  appendSummary(markdown: string): void;
  /** Sets a step output (the GITHUB_OUTPUT file) to a one-line value. Without that file, it does nothing. */
  setOutput(name: string, value: string): void;
}

/** Escapes a command's message, as the toolkit does, so a value can't end the command or start another. */
export function escapeData(value: string): string {
  return value.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

export function workflow(
  env: NodeJS.ProcessEnv = process.env,
  write: (text: string) => void = (text) => process.stdout.write(text),
  fail: () => void = () => {
    process.exitCode = 1;
  },
  append: (path: string, text: string) => void = (path, text) => appendFileSync(path, text),
): Workflow {
  const command = (name: string, message: string) => write(`::${name}::${escapeData(message)}${EOL}`);
  return {
    getInput(name, required = false) {
      const value = (env[`INPUT_${name.replaceAll(" ", "_").toUpperCase()}`] ?? "").trim();
      if (required && value === "") throw new Error(`Input required and not supplied: ${name}`);
      return value;
    },
    setSecret: (value) => command("add-mask", value),
    // A plain log line is written as it is, as the toolkit's info() does: only Tallied's own text goes through it, with
    // any outside value in it checked against a pattern first or kept to one line, so it can't start a command.
    info: (message) => write(`${message}${EOL}`),
    warning: (message) => command("warning", message),
    error: (message) => command("error", message),
    setFailed(message) {
      fail();
      command("error", message);
    },
    appendSummary(markdown) {
      const path = env.GITHUB_STEP_SUMMARY ?? "";
      if (path !== "") append(path, markdown.endsWith("\n") ? markdown : `${markdown}\n`);
    },
    setOutput(name, value) {
      // A line break would start another output: only Tallied's own one-line values go through here.
      if (!/^[a-z][a-z0-9-]*$/.test(name) || /[\r\n]/.test(value)) throw new Error(`Output ${name} isn't one line.`);
      const path = env.GITHUB_OUTPUT ?? "";
      if (path !== "") append(path, `${name}=${value}\n`);
    },
  };
}
