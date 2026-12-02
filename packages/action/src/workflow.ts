// The five runner calls the Action makes, written in GitHub's workflow-command format: read an input, mask a value,
// log a line or an error, and fail the step. They match @actions/core's behavior for these calls (the same escaping,
// checked with its test cases), so the bundle doesn't carry the toolkit and the HTTP client it brings. A value
// reaches the runner from this process's stdout, escaped, never through a shell.

import { EOL } from "node:os";

export interface Workflow {
  /** A `with:` input, trimmed. A required input that's missing or blank throws. */
  getInput(name: string, required?: boolean): string;
  /** Tells the runner to mask the value in every later log line. */
  setSecret(value: string): void;
  info(message: string): void;
  error(message: string): void;
  /** Logs the error and makes the step fail when the process exits. */
  setFailed(message: string): void;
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
): Workflow {
  const command = (name: string, message: string) => write(`::${name}::${escapeData(message)}${EOL}`);
  return {
    getInput(name, required = false) {
      const value = (env[`INPUT_${name.replaceAll(" ", "_").toUpperCase()}`] ?? "").trim();
      if (required && value === "") throw new Error(`Input required and not supplied: ${name}`);
      return value;
    },
    setSecret: (value) => command("add-mask", value),
    // A plain log line is written as it is, as the toolkit's info() does; only Tallied's own text goes through it.
    info: (message) => write(`${message}${EOL}`),
    error: (message) => command("error", message),
    setFailed(message) {
      fail();
      command("error", message);
    },
  };
}
