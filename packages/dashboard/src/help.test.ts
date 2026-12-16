import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Help's steps for waking once a day, the template workflow's comment above its cron line, the README's "When it
// publishes", and the workflow itself each name what to change; this keeps the four in step.
const HELP = readFileSync(new URL("./help.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
const WORKFLOW = readFileSync(new URL("../../../template/.github/workflows/tallied.yml", import.meta.url), "utf8");
/** The README's "When it publishes" section, from its heading to the next. */
const README = (() => {
  const text = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
  const start = text.indexOf("### When it publishes");
  const end = text.slice(start + 1).search(/\n#{1,3} /);
  return text.slice(start, end === -1 ? undefined : start + 1 + end).replace(/\s+/g, " ");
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
  for (const words of [
    "<Code>due</Code> job",
    "<Code>needs: due</Code>",
    "<Code>read</Code>'s <Code>if:</Code> line",
  ]) {
    expect([words, HELP.includes(words)]).toEqual([words, true]);
  }
  expect(HELP).toContain("<Code>keepalive</Code>'s <Code>if:</Code>");
  expect(HELP).toContain("<Code>github.event_name == 'schedule'</Code>");
  expect(COMMENT).toContain("`github.event_name == 'schedule'`");
});
