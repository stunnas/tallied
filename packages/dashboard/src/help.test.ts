import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CATCH_UP_MS, DEFAULTS, hourLabel } from "@tallied/core";
import { sectionText, TOPICS } from "./help-topics.ts";

// Help says much of what the README's user sections say, told for the dashboard. These keep the two in step: the facts
// both state, word for word where they share them, and Help's steps for waking once a day against the template
// workflow's comment above its cron line, the README's "When it publishes", and the workflow itself.

/** Every fixed line of Help, with spaces collapsed. */
const HELP = TOPICS.flatMap((topic) => [topic.intro, ...topic.sections.map(sectionText)])
  .join(" ")
  .replace(/\s+/g, " ");
/** Help's source, where code still has its backticks. */
const HELP_SOURCE = readFileSync(new URL("./help-topics.ts", import.meta.url), "utf8").replace(/\s+/g, " ");
const README_TEXT = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const README_ALL = README_TEXT.replace(/\s+/g, " ");
const WORKFLOW = readFileSync(new URL("../../../template/.github/workflows/tallied.yml", import.meta.url), "utf8");
/** The README's "When it publishes" section, from its heading to the next. */
const README = (() => {
  const start = README_TEXT.indexOf("### When it publishes");
  const end = README_TEXT.slice(start + 1).search(/\n#{1,3} /);
  return README_TEXT.slice(start, end === -1 ? undefined : start + 1 + end).replace(/\s+/g, " ");
})();
/** The comment block straight above the cron line. */
const COMMENT = (() => {
  const lines = WORKFLOW.split("\n");
  const cron = lines.findIndex((line) => line.trim().startsWith("- cron:"));
  const block: string[] = [];
  for (let i = cron - 1; i >= 0 && /^\s+#/.test(lines[i] ?? ""); i--) block.unshift(lines[i] ?? "");
  return block.map((line) => line.replace(/^\s+#\s?/, "")).join(" ");
})();

/** The lines of the workflow's job `name`, up to the next job. */
function job(name: string): string {
  const start = WORKFLOW.indexOf(`\n  ${name}:\n`);
  const next = WORKFLOW.slice(start + 1).search(/\n {2}[a-z][\w-]*:\n/);
  return WORKFLOW.slice(start, next === -1 ? undefined : start + 1 + next);
}

test("Help and the README state the same facts, in the same words", () => {
  for (const fact of [
    "Both are right.",
    "about 700 minutes a month",
    "more than 36 hours since the last publish",
    "a run started by hand publishes at once",
    "A run that keeps failing is tried on those wakes, then again the next day.",
    "Days, hours, streaks and the Rhythm card follow it. Until you set one, everything counts in UTC.",
    "TSX counts as TypeScript",
    "leaving out generated, vendored and lock files",
    "so one big paste doesn't swamp your languages",
    "public repos by name and group labels included, publish on the next run",
    "daily runs keep publishing what you approved last",
    "so `tallied.yml` can't reveal it",
    "kept in that browser tab for at most 8 hours",
    "On a public repo the run's log is public too. Private names and IDs of three characters or more are masked there.",
    "Tallied never writes a commit's email address anywhere",
    "Before each publish, a leak test checks every file and stops the run",
    "on scheduled runs re-enabling its own workflow so the daily schedule is less likely to pause",
    "Any layout works with any preset",
    "only to the repo's owner, matched by numeric user ID",
  ]) {
    const help = HELP.toLowerCase().includes(fact.replaceAll("`", "").toLowerCase());
    const readme = README_ALL.toLowerCase().includes(fact.toLowerCase());
    expect([fact, help, readme]).toEqual([fact, true, true]);
  }
});

test("Help's table of how its numbers differ from GitHub's is the README's", () => {
  const table = TOPICS.flatMap((t) => t.sections).flatMap((s) => s.blocks.filter((b) => b.kind === "table"));
  expect(table.length).toBe(1);
  const block = table[0];
  if (block?.kind !== "table") throw new Error("no table");
  for (const row of block.rows) {
    const line = README_TEXT.split("\n").find((l) => l.startsWith(`| ${row[0]} `));
    const cells = (line ?? "")
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    expect(cells).toEqual([...row]);
  }
});

test("Help's line for each card is the README's", () => {
  const cards = TOPICS.flatMap((t) => t.sections).flatMap((s) => s.blocks.filter((b) => b.kind === "cards"));
  expect(cards.length).toBe(1);
  const block = cards[0];
  if (block?.kind !== "cards") throw new Error("no cards");
  expect(block.rows.length).toBe(8);
  for (const row of block.rows) {
    const line = README_TEXT.split("\n").find((l) => l.trimStart().startsWith(`| ${row.name} `));
    const shows = (line ?? "").split("|").at(-2)?.trim();
    expect([row.name, shows]).toEqual([row.name, row.about]);
  }
});

test("every section's ID is unique within its topic, and every link goes somewhere", () => {
  for (const topic of TOPICS) {
    const ids = topic.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const block of topic.sections.flatMap((s) => s.blocks)) {
      if (block.kind !== "link") continue;
      const to = TOPICS.find((t) => t.id === block.topic)?.sections.find((s) => s.id === block.section);
      expect([block.topic, block.section, to !== undefined]).toEqual([block.topic, block.section, true]);
    }
  }
  expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
});

test("the workflow has what Help's once-a-day steps change: the due job, and read and keepalive waiting on it", () => {
  expect(job("due")).toContain("due:");
  expect(job("read")).toContain("needs: due");
  expect(job("read")).toContain("if: needs.due.outputs.due == 'true'");
  expect(job("keepalive")).toContain("needs: due");
  expect(job("keepalive")).toContain("if: github.event_name == 'schedule' && needs.due.outputs.due == 'true'");
});

test("Help, the workflow's comment and the README name the same steps", () => {
  for (const [where, text] of [
    ["comment", COMMENT],
    ["README", README],
  ] as const) {
    for (const step of [
      /remove (its|the) `?due`? job/,
      /needs: due/,
      /read`?'?s?.{0,40}if:/,
      /keepalive`?.{0,40}if:/,
    ]) {
      expect([where, String(step), step.test(text)]).toEqual([where, String(step), true]);
    }
    expect([where, text.includes("`github.event_name == 'schedule'`")]).toEqual([where, true]);
  }
  for (const words of ["`due` job", "`needs: due`", "`read`'s `if:` line", "`cron` line"]) {
    expect([words, HELP_SOURCE.includes(words)]).toEqual([words, true]);
  }
  expect(HELP_SOURCE).toContain("`keepalive`'s `if:` back to `github.event_name == 'schedule'`");
  expect(COMMENT).toContain("`github.event_name == 'schedule'`");
});

test("the catch-up window and default hour Help's text names are the run's", () => {
  // The text says "three hours" and "06:00"; the Wakes chart beside it works both out from these.
  expect(HELP).toContain("three hours");
  expect(CATCH_UP_MS).toBe(3 * 3_600_000);
  expect(HELP).toContain("06:00");
  expect(hourLabel(DEFAULTS.scheduleHour)).toBe("06:00");
});
