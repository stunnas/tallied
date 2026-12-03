// The standard fixture repos. Each covers one thing the git half must get right, and its commits are chosen so the
// right answer is obvious from the spec; the metric tests are meant to build these and assert exact numbers. Where a
// description names a rule (bots, lockfiles, the import threshold), it's the rule the metric code is meant to follow;
// that code (source-github's src/git/count.ts), not this file, is the rule's home.
import type { RepoSpec } from "./git-repo.ts";
import { PEOPLE } from "./people.ts";

export interface Scenario {
  readonly description: string;
  readonly spec: RepoSpec;
}

const { meAtWork, meAtHome, meNoreply, mona, dependabot, actionsBot, talliedBot } = PEOPLE;

export const SCENARIOS = {
  authorship: {
    description:
      "Whose commits are the user's: by a secret email, by the noreply address, by someone else, and co-authored both ways.",
    spec: {
      commits: [
        {
          message: "feat: start",
          author: meAtWork,
          date: "2026-03-02T10:00:00Z",
          files: { "src/a.ts": { lines: 10 } },
        },
        { message: "feat: home", author: meAtHome, date: "2026-03-02T11:00:00Z", files: { "src/b.ts": { lines: 20 } } },
        {
          message: "fix: from the web editor",
          author: meNoreply,
          date: "2026-03-02T12:00:00Z",
          files: { "src/c.ts": { lines: 30 } },
        },
        {
          message: "feat: mona's part",
          author: mona,
          date: "2026-03-02T13:00:00Z",
          files: { "src/d.ts": { lines: 40 } },
        },
        {
          message: "feat: paired, mona driving",
          author: mona,
          coAuthors: [meAtWork],
          date: "2026-03-02T14:00:00Z",
          files: { "src/e.ts": { lines: 50 } },
        },
        {
          message: "feat: paired, me driving",
          author: meAtWork,
          coAuthors: [mona],
          date: "2026-03-02T15:00:00Z",
          files: { "src/f.ts": { lines: 60 } },
        },
      ],
    },
  },

  timeZones: {
    description:
      "Commits near midnight, each on a different day in its own zone than in UTC, so the day they land on depends on the configured time zone; and a rebased commit whose committer date is later than its author date.",
    spec: {
      commits: [
        // 1 March 15:30 UTC: 2 March in Tokyo, where it was committed, but 1 March in UTC and in Los Angeles.
        {
          message: "feat: just after midnight in Tokyo",
          author: meAtWork,
          date: "2026-03-02T00:30:00+09:00",
          files: { "a.txt": "a\n" },
        },
        // 2 March 07:30 UTC: 1 March in Los Angeles, where it was committed, but 2 March in UTC and in Tokyo.
        {
          message: "feat: just before midnight in LA",
          author: meAtWork,
          date: "2026-03-01T23:30:00-08:00",
          files: { "b.txt": "b\n" },
        },
        {
          message: "fix: rebased later",
          author: meAtWork,
          date: "2026-03-03T09:00:00Z",
          committerDate: "2026-03-05T09:00:00Z",
          files: { "c.txt": "c\n" },
        },
      ],
    },
  },

  noise: {
    description:
      "One commit mixing real code with lockfiles, vendored and generated files, and docs. The metric code is meant to leave out the lockfiles, vendor/ and dist/ by itself, count src/ and docs/, and drop docs/ when an exclude glob such as docs/** says so.",
    spec: {
      commits: [
        {
          message: "chore: bump and build",
          author: meAtWork,
          date: "2026-03-04T10:00:00Z",
          files: {
            "src/app.ts": { lines: 12 },
            "bun.lock": { lines: 300 },
            "package-lock.json": { lines: 400 },
            "yarn.lock": { lines: 500 },
            "pnpm-lock.yaml": { lines: 600 },
            "vendor/lib.js": { lines: 700 },
            "dist/app.min.js": { lines: 800 },
            "docs/guide.md": { lines: 9 },
          },
        },
      ],
    },
  },

  merges: {
    description:
      "A feature branch with two commits merged into main with a merge commit; the merge itself is meant to count as no lines.",
    spec: {
      commits: [
        { message: "chore: base", author: meAtWork, date: "2026-03-05T09:00:00Z", files: { "README.md": "base\n" } },
        {
          message: "feat: part one",
          author: meAtWork,
          date: "2026-03-05T10:00:00Z",
          branch: "feature",
          files: { "src/one.ts": { lines: 15 } },
        },
        {
          message: "feat: part two",
          author: meAtWork,
          date: "2026-03-05T11:00:00Z",
          branch: "feature",
          files: { "src/two.ts": { lines: 25 } },
        },
        { message: "Merge branch 'feature'", author: meAtWork, date: "2026-03-05T12:00:00Z", merge: "feature" },
      ],
    },
  },

  bots: {
    description:
      "Commits by Dependabot, the Actions bot and Tallied's own output commits, none of which should count as the user's.",
    spec: {
      commits: [
        {
          message: "feat: real work",
          author: meAtWork,
          date: "2026-03-06T09:00:00Z",
          files: { "src/x.ts": { lines: 5 } },
        },
        {
          message: "chore(deps): bump yaml",
          author: dependabot,
          committer: actionsBot,
          date: "2026-03-06T10:00:00Z",
          files: { "package.json": { lines: 3 } },
        },
        {
          message: "ci: update workflow",
          author: actionsBot,
          date: "2026-03-06T11:00:00Z",
          files: { "ci.yml": { lines: 4 } },
        },
        {
          message: "chore(tallied): update stats for 2026-03-06",
          author: talliedBot,
          date: "2026-03-06T12:00:00Z",
          files: { "tallied.json": { lines: 200 } },
        },
      ],
    },
  },

  imports: {
    description:
      "Big single commits around the intended 5,000-line import threshold: exactly 5,000 lines should be ordinary, 5,001 an import.",
    spec: {
      commits: [
        {
          message: "feat: exactly at the line",
          author: meAtWork,
          date: "2026-03-07T09:00:00Z",
          files: { "src/at.ts": { lines: 5000 } },
        },
        {
          message: "chore: vendor in a library",
          author: meAtWork,
          date: "2026-03-07T10:00:00Z",
          files: { "src/over.ts": { lines: 5001 } },
        },
        {
          message: "refactor: remove the library",
          author: meAtWork,
          date: "2026-03-07T11:00:00Z",
          files: { "src/over.ts": null },
        },
      ],
    },
  },
} as const satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof SCENARIOS;
