// The `read` command's work, with no file or network access: config text in, the files to publish out. It reads the
// config, publishes the data file from what was collected, and checks everything before anything leaves the job: the
// leak test on every file, the card check on every card, and the data file against the size its readers accept. Any
// problem stops the run.
//
// Sources aren't built yet, so a run collects nothing and publishes an empty data file; the source packages fill in
// `collected` and the leak terms.

import {
  type Collected,
  type Issue,
  type LeakViolation,
  leakTest,
  MAX_DATA_FILE_BYTES,
  type OutputFile,
  publish,
  type ResolvedConfig,
  readConfig,
} from "@tallied/core";
import { checkCard } from "@tallied/render-cards";

export const DATA_FILE_PATH = "tallied.json";

export interface ReadRunInput {
  readonly configText: string;
  /** The config's path as the workflow gave it, for problem messages. */
  readonly configName: string;
  readonly now: Date;
  /** The account that owns the user's Tallied repo, from GITHUB_REPOSITORY_OWNER. */
  readonly talliedOwner: string;
  /** The largest data file allowed, in bytes. Tests lower it. */
  readonly maxDataFileBytes?: number;
}

/**
 * What the run produced. `collected` comes back on failure too, whenever the config was read, so the caller can mask
 * every private name before it logs a single problem.
 */
export type ReadRunResult =
  | { readonly ok: true; readonly config: ResolvedConfig; readonly collected: Collected; readonly files: OutputFile[] }
  | { readonly ok: false; readonly collected?: Collected; readonly problems: readonly string[] };

export function readRun(input: ReadRunInput): ReadRunResult {
  const parsed = readConfig(input.configText);
  if (!parsed.ok) return { ok: false, problems: parsed.issues.map((issue) => configProblem(input.configName, issue)) };
  const config = parsed.value;
  const collected: Collected = {
    generatedAt: toSeconds(input.now),
    timezone: config.timezone ?? "UTC",
    repos: [],
    days: [],
  };
  const dataFile = publish(collected, config);
  // Compact: the file is for programs, and indentation makes a large account's file about two-thirds larger.
  const text = `${JSON.stringify(dataFile)}\n`;
  const files: OutputFile[] = [{ path: DATA_FILE_PATH, text }];
  const maxBytes = input.maxDataFileBytes ?? MAX_DATA_FILE_BYTES;
  const bytes = new TextEncoder().encode(text).length;
  const problems = [
    ...(bytes > maxBytes
      ? [`${DATA_FILE_PATH} is ${bytes} bytes, over the ${maxBytes}-byte limit its readers accept`]
      : []),
    ...leakTest({
      collected,
      config,
      dataFile,
      files,
      terms: { unnamedOwners: [], emails: [] },
      talliedOwner: input.talliedOwner,
    }).map(leakProblem),
    ...files.flatMap(cardProblems),
  ];
  return problems.length === 0 ? { ok: true, config, collected, files } : { ok: false, collected, problems };
}

/** The timestamp the data file takes: UTC to the second, as `2026-12-02T06:00:00Z`. */
export function toSeconds(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

// Problems name the rule and where it broke, never the text that matched: the run's log is public.
function configProblem(configName: string, issue: Issue): string {
  return `${configName} ${issue.path || "/"}: ${issue.message}`;
}

export function leakProblem(violation: LeakViolation): string {
  const where = "line" in violation ? `${violation.path}:${violation.line}` : violation.path;
  return `Leak test: ${violation.rule} in ${where}`;
}

export function cardProblems(file: OutputFile): string[] {
  if (!file.path.endsWith(".svg")) return [];
  const check = checkCard(file.text);
  return check.ok ? [] : check.violations.map((v) => `Card check: ${v.rule} in ${file.path}:${v.line}`);
}
