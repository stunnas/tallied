// The `read` command's work: config text in, the files to publish out, with no file or network access of its own except
// the cards' fonts, read from the folder and the remote source `cards` gives. It reads the
// config, publishes the data file from what was collected, and checks everything before anything leaves the job: the
// leak test on every file but the dashboard's exact copies of its build (dashboard.ts says why) and on the run summary, the card check on every card, and the data file against the size
// its readers accept. Any problem stops the run.
//
// The widening gate (core's widening.ts) decides which config is published: the config as written when the owner
// approved this run, otherwise the config narrowed to the baseline's approved settings, with what's held back listed
// in the run summary by its place in the config. A group whose only active repo is private is gated once the sources
// have been collected (core's private-groups.ts), with the fingerprint maker main.ts gives.
//
// What the sources collected comes in as `activity`, with the leak terms and problems the collect step found; main.ts
// collects with publishingConfig's config, so a source that isn't approved yet is never read.
//
// Given `cards`, the run also draws every card from the data file (draw-cards.ts), and they go through the same checks;
// the job summary then ends with the README snippet.

import {
  type ApprovedSettings,
  type Collected,
  DEFAULTS,
  dataFileLanguages,
  describeChange,
  exposureOf,
  type Fingerprint,
  gateGroups,
  type Issue,
  type LastPublish,
  type LeakTerms,
  type LeakViolation,
  leakTest,
  MAX_DATA_FILE_BYTES,
  narrowToApproved,
  numberReuseIssues,
  type OutputFile,
  publish,
  type ResolvedConfig,
  soleRepoGroups,
  type WideningChange,
  wideningChanges,
} from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { checkCard, type RemoteSource } from "@tallied/render-cards";
import { forLanguages, isBuiltDashboardFile } from "./dashboard.ts";
import { cardViolationProblem, drawCards } from "./draw-cards.ts";

import { MIN_KEY_LENGTH } from "./fingerprint.ts";
import { DATA_FILE_PATH, SUMMARY_PATH } from "./paths.ts";

/** What the run knows about its baseline, for the summary. */
export type BaselineState =
  | { readonly outcome: "found" }
  | { readonly outcome: "absent" | "failed"; readonly reason: string };

export interface ReadRunInput {
  readonly configText: string;
  /** The config's path as the workflow gave it, for problem messages. */
  readonly configName: string;
  readonly now: Date;
  /** The account that owns the user's Tallied repo, from GITHUB_REPOSITORY_OWNER. */
  readonly talliedOwner: string;
  /** The approved settings from the deployed data file, or undefined when there are none. */
  readonly approved: ApprovedSettings | undefined;
  /** What the deployed data file showed, for the repos that changed visibility since; undefined when there's none. */
  readonly lastPublish?: LastPublish | undefined;
  /** How the baseline was found, for the summary. Defaults to found or absent, by `approved`. */
  readonly baseline?: BaselineState;
  /** True only on a new run the owner started by hand with the approval box ticked (approval.ts decides). */
  readonly approveWidening: boolean;
  /** Why a ticked approval box didn't approve this run (approval.ts), for the summary. */
  readonly approvalRefusal?: string;
  /** What the sources collected, with the config publishingConfig gave. Without it the data file has no activity. */
  readonly activity?: Pick<Collected, "repos" | "days" | "followers" | "elsewhere">;
  /** The leak terms the sources found: unnamed source owners and the user's emails. */
  readonly terms?: Pick<LeakTerms, "unnamedOwners" | "emails">;
  /** Problems the sources found, such as a repo the config names that can't be used. Any stops the run. */
  readonly sourceProblems?: readonly string[];
  /** True when the sources left contributions elsewhere out because one reads a private repo, for the summary. */
  readonly elsewhereLeftOut?: true;
  /**
   * Makes the fingerprint of a group's only active private repo from its label and the repo's ID (fingerprint.ts);
   * undefined
   * without the TALLIED_FINGERPRINT_KEY secret, when every such group waits.
   */
  readonly fingerprint?: Fingerprint | undefined;
  /** The largest data file allowed, in bytes. Tests lower it. */
  readonly maxDataFileBytes?: number;
  /** Where the cards' fonts come from and where they'll be served; without it, the run draws no cards. */
  readonly cards?: CardsInput;
  /**
   * The dashboard's files to publish beside the data file (dashboard.ts), of which only the data file's languages'
   * logos are published; without them, no dashboard.
   */
  readonly dashboard?: readonly OutputFile[];
}

export interface CardsInput {
  /** The folder of the fonts render-cards keeps. */
  readonly fontsDir: URL;
  /** Where fonts for other scripts come from. */
  readonly remote?: RemoteSource | undefined;
  /** The Pages site's address, ending in "/", for the README snippet. */
  readonly site: string;
}

/** What the run produced. The caller has already masked everything private the sources returned (main.ts). */
export type ReadRunResult =
  | {
      readonly ok: true;
      /** The config this run published with: as written, or narrowed to the approved settings. */
      readonly config: ResolvedConfig;
      readonly collected: Collected;
      readonly files: OutputFile[];
      /** The widening changes in the config: published if `wideningApproved`, otherwise waiting. */
      readonly changes: readonly WideningChange[];
      /** Whether this run approved the widening changes (and so published the config as written). */
      readonly wideningApproved: boolean;
      /** Markdown for the job summary, leak-tested like the files. */
      readonly summary: string;
    }
  | { readonly ok: false; readonly problems: readonly string[] };

/** What readRun takes as `activity` from a collect result: repos and days, and followers when read. */
export function activityOf(
  result: Pick<Collected, "repos" | "days"> & {
    readonly followers?: number | undefined;
    readonly elsewhere?: Collected["elsewhere"] | undefined;
  },
): Pick<Collected, "repos" | "days" | "followers" | "elsewhere"> {
  return {
    repos: result.repos,
    days: result.days,
    ...(result.followers === undefined ? {} : { followers: result.followers }),
    ...(result.elsewhere === undefined ? {} : { elsewhere: result.elsewhere }),
  };
}

/** The config a run publishes with: as written when it approves, otherwise narrowed to the approved settings. */
export function publishingConfig(
  config: ResolvedConfig,
  approved: ApprovedSettings | undefined,
  approveWidening: boolean,
): ResolvedConfig {
  return approveWidening ? config : narrowToApproved(config, approved);
}

export async function readRun(input: ReadRunInput): Promise<ReadRunResult> {
  const parsed = readConfig(input.configText);
  if (!parsed.ok) return { ok: false, problems: parsed.issues.map((issue) => configProblem(input.configName, issue)) };
  // A number an earlier publish used stays on its repo or retired, whether or not this run approves (publish/numbers.ts).
  const reused = numberReuseIssues(parsed.value, input.approved);
  if (reused.length > 0) {
    return {
      ok: false,
      problems: [...reused.map((issue) => configProblem(input.configName, issue)), NUMBERS_FROM_BASELINE],
    };
  }
  const configChanges = wideningChanges(parsed.value, input.approved);
  const config = publishingConfig(parsed.value, input.approved, input.approveWidening);
  const collected: Collected = {
    generatedAt: toSeconds(input.now),
    timezone: config.timezone ?? DEFAULTS.timezone,
    repos: input.activity?.repos ?? [],
    days: input.activity?.days ?? [],
    ...(input.activity?.followers === undefined ? {} : { followers: input.activity.followers }),
    ...(input.activity?.elsewhere === undefined ? {} : { elsewhere: input.activity.elsewhere }),
  };
  // A group whose only active repo is private is decided by what was collected, so it's gated here, after collecting.
  const groups = gateGroups(
    soleRepoGroups(collected, config),
    input.approved,
    input.approveWidening,
    input.fingerprint,
  );
  const changes = [...configChanges, ...groups.changes];
  const dataFile = publish(collected, config, input.lastPublish, groups);
  // Compact: the file is for programs, and indentation makes a large account's file about two-thirds larger.
  const text = `${JSON.stringify(dataFile)}\n`;
  const files: OutputFile[] = [{ path: DATA_FILE_PATH, text }];
  const drawn =
    input.cards === undefined
      ? undefined
      : await drawCards({
          dataFile,
          config,
          configName: input.configName,
          login: input.talliedOwner,
          keyOfId: keyOfId(collected, config),
          site: input.cards.site,
          fontsDir: input.cards.fontsDir,
          remote: input.cards.remote,
        });
  files.push(...(drawn?.files ?? []), ...forLanguages(input.dashboard ?? [], dataFileLanguages(dataFile)));
  const baseline: BaselineState =
    input.baseline ??
    (input.approved === undefined ? { outcome: "absent", reason: "no deployed tallied.json" } : { outcome: "found" });
  const summary =
    runSummary(changes, input.approveWidening, baseline, input.approvalRefusal, groups.withoutKey.length) +
    withoutKeySummary(groups.withoutKey) +
    (input.elsewhereLeftOut === true && config.contributionsElsewhere ? ELSEWHERE_LEFT_OUT : "") +
    (drawn === undefined ? "" : cardsSummary(drawn.snippet, drawn.repeats));
  const maxBytes = input.maxDataFileBytes ?? MAX_DATA_FILE_BYTES;
  const bytes = new TextEncoder().encode(text).length;
  const problems = [
    // A problem at a place in the config names the file; a source's own failure stands as it is.
    ...(input.sourceProblems ?? []).map((problem) =>
      /^(groups|private|named)\b/.test(problem) ? `${input.configName} ${problem}` : problem,
    ),
    ...(drawn?.problems ?? []),
    ...(bytes > maxBytes
      ? [`${DATA_FILE_PATH} is ${bytes} bytes, over the ${maxBytes}-byte limit its readers accept`]
      : []),
    ...leakTest({
      collected,
      config,
      dataFile,
      files: [
        // The dashboard's files exactly as the Action's build wrote them hold no data; any other file is scanned.
        ...files
          .filter((file) => !isBuiltDashboardFile(file))
          .map((file) => withoutFontData(file, drawn?.fonts.get(file.path))),
        { path: SUMMARY_PATH, text: summary },
      ],
      dataFilePath: DATA_FILE_PATH,
      terms: input.terms ?? { unnamedOwners: [], emails: [] },
      talliedOwner: input.talliedOwner,
      // The leak test works out which such groups may publish from the baseline and the key, not from the file.
      groupApproval: {
        approved: input.approved?.privateGroups ?? [],
        approve: input.approveWidening,
        fingerprint: input.fingerprint,
      },
    }).map(leakProblem),
    ...files.flatMap((file) => cardProblems(file, drawn?.fonts.get(file.path))),
  ];
  return problems.length === 0
    ? { ok: true, config, collected, files, changes, wideningApproved: input.approveWidening, summary }
    : { ok: false, problems };
}

/** Said with a number reused: where the numbers it's held to come from, in case that file isn't the owner's. */
export const NUMBERS_FROM_BASELINE =
  "The numbers above come from the settings of the tallied.json deployed to Pages. If they aren't from a publish you " +
  'made, your Pages site was changed. Protect it (the template README\'s "Keeping it safe"), add every number named ' +
  "above to private.retiredNumbers, and give a new number to each row of yours named above. Then start a run with " +
  '"Approve waiting changes" ticked: its publish replaces the file and brings back anything that file held back.';

/**
 * The summary's note for the groups that wait because the run has no key to approve them with. Its words avoid ones a
 * private repo is likely to be called, as the leak test checks the summary for every private repo's name.
 */
export function withoutKeySummary(paths: readonly string[]): string {
  if (paths.length === 0) return "";
  return [
    "",
    `${paths.length} group(s) wait whether or not this run approves: each one's only active repo is private, and ` +
      "approving that needs TALLIED_FINGERPRINT_KEY, which this run doesn't have or can't use (it needs at least " +
      `${MIN_KEY_LENGTH} characters, not one character over and over). Add it to the tallied-sources environment as ` +
      'the template README\'s "Approving changes" says, then approve:',
    "",
    ...paths.map((path) => `- ${path}`),
    "",
  ].join("\n");
}

/** The summary's note when contributions elsewhere are on but collect left them out (source-github's collect.ts). */
export const ELSEWHERE_LEFT_OUT =
  "\nContributions elsewhere are on, but this run didn't publish their daily counts: a source reads a private " +
  "repo, and GitHub's count of private contributions can include work in repos Tallied reads. Any run where every " +
  "source reads public repos only publishes them.\n";

/** The job summary: what the run published against what was approved. Places in the config only, never values. */
export function runSummary(
  changes: readonly WideningChange[],
  wideningApproved: boolean,
  baseline: BaselineState,
  approvalRefusal?: string,
  /** How many groups wait for the fingerprint key (withoutKeySummary lists them), which no approval can publish yet. */
  waitingForKey = 0,
): string {
  const lines = ["## Tallied", ""];
  if (approvalRefusal !== undefined) {
    lines.push(`"Approve waiting changes" was ticked, but it can't approve this run: ${approvalRefusal}.`, "");
  }
  if (baseline.outcome === "found") lines.push("Approved settings: from the deployed tallied.json.");
  else if (baseline.outcome === "absent") {
    lines.push(
      wideningApproved
        ? `No approved settings before this run (${baseline.reason}).`
        : `No approved settings yet (${baseline.reason}), so nothing counts as approved.`,
    );
  } else {
    lines.push(`The approved settings couldn't be read (${baseline.reason}); this run approved the config as written.`);
  }
  // Without a last publish there's nothing to hold anonymous row numbers to (core's publish/numbers.ts).
  if (baseline.outcome !== "found" && wideningApproved) {
    lines.push("", "Anonymous row numbers weren't checked against a last publish, since none could be read.");
  }
  lines.push("");
  if (changes.length === 0) {
    lines.push(
      waitingForKey === 0
        ? "Everything in the config is approved; nothing is waiting."
        : "Nothing in the config waits for approval, but the groups below can't be approved yet.",
    );
  } else if (wideningApproved) {
    lines.push(`Published ${changes.length} change(s) you approved on this run:`, "");
    for (const change of changes) lines.push(`- ${describeChange(change)}`);
  } else {
    lines.push(`${changes.length} change(s) in the config would show more, and are waiting for your approval:`, "");
    for (const change of changes) lines.push(`- ${describeChange(change)}`);
    lines.push(
      "",
      "Everything else was published. To publish these too, check the config, then start a new run of this workflow " +
        'from the Actions tab (Run workflow, not Re-run) on the default branch with "Approve waiting changes" ticked.',
    );
  }
  return `${lines.join("\n")}\n`;
}

/**
 * The cards part of the job summary: any cards.scoped entries not drawn because they repeat an earlier one, by their
 * place in the config, then the README snippet, folded so the summary stays short.
 */
export function cardsSummary(snippet: string, repeats: readonly string[] = []): string {
  return [
    "",
    "### Cards",
    "",
    "The cards are in `cards/` on the Pages site. To show them in a README, paste the snippet below (also in",
    "`cards/README.md` there).",
    "",
    ...(repeats.length === 0
      ? []
      : [`Not drawn, since each repeats an earlier card for the same group or repo: ${repeats.join(", ")}.`, ""]),
    "<details><summary>README snippet</summary>",
    "",
    "```html",
    snippet.trimEnd(),
    "```",
    "",
    "</details>",
    "",
  ].join("\n");
}

/** The data file's key for a collected repo, by node ID, as publish gave it; undefined for a repo with no entry. */
function keyOfId(collected: Collected, config: ResolvedConfig): (id: string) => string | undefined {
  const { shown } = exposureOf(collected, config);
  return (id) => shown.get(id)?.key;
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

/**
 * `file` for the leak test, each font its renderer embedded replaced by a placeholder. A font's base64 is bytes, not
 * text, but read as text it holds thousands of short "words" by chance, any of which could match a short private name
 * and stop runs for no reason, day after day. Only the exact URLs the renderer made, inside `url("…")`, are replaced, so any other text,
 * one written to look like a font included, is still scanned; the card check, which reads the file as published, refuses
 * a font from anywhere else.
 */
export function withoutFontData(file: OutputFile, embeddedFonts: readonly string[] = []): OutputFile {
  let text = file.text;
  for (const url of embeddedFonts) text = text.replaceAll(`url("${url}")`, 'url("data:font/embedded")');
  return text === file.text ? file : { path: file.path, text };
}

/** The card check on an SVG the run would publish, with the fonts its renderer embedded; none for another file. */
export function cardProblems(file: OutputFile, embeddedFonts: readonly string[] = []): string[] {
  if (!file.path.endsWith(".svg")) return [];
  const check = checkCard(file.text, { embeddedFonts });
  return check.ok ? [] : check.violations.map((v) => cardViolationProblem(file.path, v));
}
