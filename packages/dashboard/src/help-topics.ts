// Help's content: seven topics, each a reading page of sections. It's the README's user sections ("Make it yours", "Why
// your numbers differ from GitHub's", "Your privacy") told for the dashboard; help.test.ts checks that the facts it
// lists, the numbers table and the cards' lines say the same in both. Text is plain, with `backticks` around code. "On your page" lines and warnings are worked out from
// the reader's setup (help-setup.ts) and left out while it's unknown.

import { hourLabel } from "@tallied/core";
import { CARD_TITLES } from "@tallied/render-cards/titles";
import { placeOf, type Setup, toDo } from "./help-setup.ts";

/** About how many Actions minutes a month the hourly wakes use on a private repo, and GitHub Free's allowance. */
export const MINUTES = { used: 700, free: 2000 } as const;

/** What a section helps with: the "I want to" filter's three choices. */
export type Need = "fix" | "change" | "understand";

/** A line worked out from the reader's setup, or undefined to leave it out. */
type Say = (setup: Setup) => string | undefined;

export type Block =
  | { readonly kind: "p"; readonly text: string }
  /** About the reader's own page: shown only when their setup gives it. */
  | { readonly kind: "mine"; readonly say: Say }
  /** Something to act on now, from the reader's setup. */
  | { readonly kind: "warn"; readonly say: Say }
  | { readonly kind: "code"; readonly file: string; readonly text: string }
  | { readonly kind: "steps"; readonly items: readonly string[] }
  | {
      readonly kind: "table";
      /** What the table is about, for a screen reader reaching it to scroll it. */
      readonly label: string;
      readonly head: readonly [string, string, string];
      readonly rows: readonly (readonly [string, string, string])[];
    }
  | { readonly kind: "cards"; readonly rows: readonly { readonly name: string; readonly about: string }[] }
  /** A day's 24 wakes, the reader's hour and the catch-up wakes marked. */
  | { readonly kind: "wakes" }
  /** Settings' save, as its steps: edit, review, pull request, merge, next run. */
  | { readonly kind: "flow" }
  /** A private repo's wakes against GitHub Free's minutes. */
  | { readonly kind: "meter" }
  | { readonly kind: "link"; readonly text: string; readonly topic: string; readonly section: string };

export interface Section {
  readonly id: string;
  readonly title: string;
  readonly need: Need;
  readonly blocks: readonly Block[];
  /**
   * Whether the section is about the reader's setup: false hides it under "Only my setup", undefined (unknown, or
   * true for everyone) keeps it.
   */
  readonly applies?: (setup: Setup) => boolean | undefined;
}

export interface Badge {
  readonly text: string;
  readonly tone: "ok" | "warn";
}

export interface Topic {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly sections: readonly Section[];
  readonly badge?: (setup: Setup) => Badge | undefined;
}

/** "1 change" or "3 changes". */
const changes = (n: number) => (n === 1 ? "1 change" : `${n} changes`);

const waitingLine: Say = (s) => {
  const waiting = s.live?.waiting;
  if (waiting === undefined || waiting.length === 0) return undefined;
  return `${changes(waiting.length)} waiting for your approval: ${waiting.join("; ")}. Until you approve, daily runs keep publishing what you approved last.`;
};

const refusedLine: Say = (s) =>
  s.live?.refused === true
    ? "The run would refuse your tallied.yml as it stands, so nothing new publishes until it's fixed. Settings says what's wrong."
    : undefined;

/**
 * "06:00 in New York" from the schedule, once it's been read; none for a tallied.yml the run would refuse, whose hour is
 * only the fallback the run tries at.
 */
const yourHour = (s: Setup) =>
  s.live === undefined || s.live.refused ? undefined : `${hourLabel(s.live.hour)} in ${placeOf(s.live.timezone)}`;

export const TOPICS: readonly Topic[] = [
  {
    id: "schedule",
    title: "Schedule",
    intro:
      "Your stats publish once a day, from your hour in your time zone. The workflow wakes every hour, and the first wake after your hour publishes.",
    badge: (s) =>
      s.published === undefined
        ? undefined
        : s.published.stale
          ? { text: "Late", tone: "warn" }
          : { text: "On time", tone: "ok" },
    sections: [
      {
        id: "day",
        title: "Your day at a glance",
        need: "understand",
        blocks: [
          { kind: "wakes" },
          {
            kind: "mine",
            say: (s) => {
              const hour = yourHour(s);
              return hour === undefined
                ? undefined
                : `You publish from ${hour}. The first wake after it publishes; the wakes in the three hours after it catch up only if GitHub started that one late or skipped it.`;
            },
          },
          {
            kind: "p",
            text: "The other wakes stop after one short job. Your hour is 06:00 until you set one, in your time zone, or UTC until you set that.",
          },
        ],
      },
      {
        id: "late",
        title: "When GitHub runs late",
        need: "fix",
        blocks: [
          {
            kind: "p",
            text: "GitHub starts scheduled runs late when it's busy, and sometimes skips one. For three hours after your hour, the next wake catches up. If GitHub skips them all, that day is missed and the next day publishes as usual.",
          },
          { kind: "p", text: "A run that keeps failing is tried on those wakes, then again the next day." },
        ],
      },
      {
        id: "hour",
        title: "Change the hour",
        need: "change",
        blocks: [
          {
            kind: "steps",
            items: [
              "Sign in, then open Settings › Schedule and pick the hour under Publishes from.",
              "Choose Review and save, then Save as pull request. It opens a pull request changing tallied.yml.",
              "Merge the pull request on GitHub. The next wake uses the new hour.",
            ],
          },
          { kind: "p", text: "Or edit `tallied.yml` yourself, on GitHub or in a clone:" },
          { kind: "code", file: "tallied.yml", text: "schedule:\n  hour: 22" },
          {
            kind: "p",
            text: "A new hour or time zone whose time passed more than three hours before you merge it starts the next day, which can leave more than 36 hours since the last publish, so the freshness alarm may email you; a run started by hand publishes at once, from your repo's Actions tab.",
          },
        ],
      },
      {
        id: "once",
        title: "Wake once a day instead",
        need: "change",
        blocks: [
          {
            kind: "p",
            text: "Fewer wakes use fewer Actions minutes, which only matters on a private repo. You give up the catch-up wakes.",
          },
          {
            kind: "steps",
            items: [
              "Open `.github/workflows/tallied.yml` and set its `cron` line to one time a day, in UTC.",
              "Remove its `due` job, and the `needs: due` lines.",
              "Remove `read`'s `if:` line.",
              "Cut `keepalive`'s `if:` back to `github.event_name == 'schedule'`.",
            ],
          },
          {
            kind: "code",
            file: ".github/workflows/tallied.yml",
            text: 'on:\n  schedule:\n    - cron: "17 6 * * *" # 06:17 UTC',
          },
          {
            kind: "p",
            text: "It then runs at that time and ignores the hour in tallied.yml. Settings can't make this change for you, by design: the sign-in App has no Workflows permission.",
          },
        ],
      },
      {
        id: "paused",
        title: "If GitHub pauses the schedule",
        need: "fix",
        blocks: [
          {
            kind: "p",
            text: "GitHub pauses scheduled workflows in a public repo with no activity for 60 days. Tallied guards against it, on scheduled runs re-enabling its own workflow so the daily schedule is less likely to pause, and the freshness alarm emails you if nothing publishes for more than 36 hours.",
          },
        ],
      },
      {
        id: "old",
        title: "Workflows from before v0.9.0",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "These run once a day at their own `cron` time, whatever the hour says, until you move to the template's workflow. The CHANGELOG's v0.9.0 entry, under Update, says how.",
          },
        ],
      },
    ],
  },
  {
    id: "cost",
    title: "Cost",
    intro:
      "What Tallied costs in GitHub Actions minutes: nothing on a public repo, a share of your account's minutes on a private one.",
    sections: [
      {
        id: "public",
        title: "On a public repo",
        need: "understand",
        blocks: [
          { kind: "p", text: "Nothing: GitHub doesn't count Actions minutes on public repos, so every wake is free." },
        ],
      },
      {
        id: "private",
        title: "On a private repo",
        need: "understand",
        blocks: [
          { kind: "meter" },
          {
            kind: "p",
            text: `GitHub counts each job as at least a minute. The 23 wakes a day that aren't due run one short job each, about ${MINUTES.used} minutes a month: about a third of GitHub Free's ${MINUTES.free.toLocaleString("en-US")}. The publish adds its own minutes once a day.`,
          },
        ],
      },
      {
        id: "less",
        title: "Spend less",
        need: "change",
        blocks: [
          {
            kind: "p",
            text: "Have the workflow wake once a day instead of every hour. You give up the catch-up wakes.",
          },
          { kind: "link", text: "Wake once a day instead", topic: "schedule", section: "once" },
        ],
      },
    ],
  },
  {
    id: "settings",
    title: "Settings and approvals",
    intro:
      "Settings edits your real tallied.yml through pull requests you merge. Changes that would publish more also wait for your approval.",
    badge: (s) => {
      const n = s.live?.waiting?.length ?? 0;
      return n === 0 ? undefined : { text: `${n} waiting`, tone: "warn" };
    },
    sections: [
      {
        id: "save",
        title: "How saving works",
        need: "understand",
        blocks: [
          { kind: "flow" },
          {
            kind: "p",
            text: "Saving opens a pull request on tallied.yml from a `tallied-settings-…` branch. Nothing changes until you merge it; the next run then uses it.",
          },
        ],
      },
      {
        id: "approve",
        title: "Changes that wait for approval",
        need: "fix",
        blocks: [
          { kind: "warn", say: waitingLine },
          {
            kind: "p",
            text: "Some changes, such as naming a private repo or adding a source, wait until you approve them with one run you start by hand: Approve and run on the Overview, or the workflow's Approve waiting changes box. Until then, daily runs keep publishing what you approved last. The rest, public repos by name and group labels included, publish on the next run. One more waits, which only a run can find: a group whose only active repo is private. Settings › Groups marks the ones it can tell from the file, and once a run holds one, the Overview names it and Settings › Groups says it's held.",
          },
          {
            kind: "p",
            text: "Settings marks each change as you make it: Waits for approval, Shows more, no approval (it publishes on the next run without asking), or Shows less (past days' files keep what they published). Where it shows, beside a mark, says what the change does in the data file, the cards and the dashboard, and What strangers see lists everything your page publishes, now and after you save.",
          },
          {
            kind: "p",
            text: "Settings › Privacy turns on publishing how many private repos you have, and sets what each Private project row shows. Turning the count on, or raising a row's level, past what you approved waits for your approval; back up to what's approved, it shows more without asking. Turning either down shows less from the next run that publishes it; the rows' level, once a row follows it.",
          },
        ],
      },
      {
        id: "signin",
        title: "Signing in",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "Signed out, Settings is read-only. Sign in with GitHub to edit. The sign-in Worker gives the token only to the repo's owner, matched by numeric user ID, so no one else can.",
          },
          {
            kind: "p",
            text: "GitHub's token for the sign-in App is kept in that browser tab for at most 8 hours, then you sign in again. Anything you saved is already a pull request, so none of it is lost.",
          },
          {
            kind: "p",
            text: "Your unsaved edits are kept in that tab too, so a reload keeps them, and Undo steps back one edit at a time. Discard, signing out or the sign-in ending drops them.",
          },
        ],
      },
      {
        id: "cant",
        title: "What Settings can't change",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "Your workflow file, by design: the sign-in App has no Workflows permission, so a sign-in that ever leaked couldn't change your workflow's steps or the Action it runs. It could still change tallied.yml; Tallied's README, under \"The sign-in Worker\", says what that allows.",
          },
        ],
      },
    ],
  },
  {
    id: "numbers",
    title: "Your numbers",
    intro: "Tallied and GitHub count different things, so their numbers rarely match. Both are right.",
    sections: [
      {
        id: "github",
        title: "Why they differ from GitHub's",
        need: "understand",
        blocks: [
          {
            kind: "table",
            label: "How Tallied's numbers differ from GitHub's",
            head: ["", "GitHub's contribution count", "Tallied"],
            rows: [
              [
                "What counts",
                "Every kind of contribution, added into one number",
                "Commits, PRs merged, reviews and so on, each its own figure",
              ],
              [
                "Merged PRs",
                "Counted twice: once as the PR, and again as the commits it lands on the default branch",
                "The commits count as commits and the PR as a PR, in separate figures",
              ],
              [
                "Merges",
                "A merge commit counts as a commit",
                "The cards' commit counts leave merge commits out; the Rhythm card, the Public and private card's hours, and `tallied.json`'s daily commits include them",
              ],
              ["Days", "UTC", "Your time zone, once you set one"],
            ],
          },
        ],
      },
      {
        id: "langs",
        title: "Languages",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "Tallied counts the lines you changed yourself in the past year, leaving out generated, vendored and lock files. Bulk imports, such as a commit that adds a whole library, are counted apart, so one big paste doesn't swamp your languages. Languages count the way GitHub groups them, so TSX counts as TypeScript. To change how many languages the cards name, or hide one, use Settings › Languages, or `languages` in tallied.yml. A hidden language still counts in every total, and tallied.json still lists it.",
          },
        ],
      },
      {
        id: "tz",
        title: "Time zone",
        need: "change",
        blocks: [
          {
            kind: "mine",
            say: (s) =>
              s.timezone === undefined
                ? undefined
                : s.timezone.set
                  ? `Your days count in ${s.timezone.name}.`
                  : "You haven't set a time zone, so your days count in UTC.",
          },
          {
            kind: "p",
            text: "Days, hours, streaks and the Rhythm card follow it. Until you set one, everything counts in UTC. Set it in Settings › Schedule, or in tallied.yml:",
          },
          { kind: "code", file: "tallied.yml", text: "timezone: America/New_York" },
        ],
      },
    ],
  },
  {
    id: "privacy",
    title: "Privacy",
    intro:
      "Private work always counts in your totals. What it shows by name is up to you, and a leak test checks every publish.",
    badge: (s) =>
      s.named === undefined ? undefined : { text: s.named === 0 ? "Names hidden" : `${s.named} named`, tone: "ok" },
    sections: [
      {
        id: "private",
        title: "What your private work shows",
        need: "understand",
        blocks: [
          {
            kind: "mine",
            say: (s) =>
              s.named === undefined
                ? undefined
                : s.named === 0
                  ? "Your private work is counted, and none of it is shown by name."
                  : `Your private work is counted, and ${s.named === 1 ? "1 private repo shows" : `${s.named} private repos show`} by name.`,
          },
          {
            kind: "p",
            text: "A private repo shows by name only when you list it in `named.repos`. It's always given by its node ID, never its name, so `tallied.yml` can't reveal it.",
          },
          { kind: "code", file: "tallied.yml", text: "named:\n  repos: [R_kgDOBBBBBB] # a placeholder node ID" },
          { kind: "p", text: "To find a repo's node ID, run `gh api repos/OWNER/NAME --jq .node_id`." },
          {
            kind: "p",
            text: "To publish how many private repos you have, or set what each Private project row shows, use Settings › Privacy, or `private` in tallied.yml.",
          },
        ],
      },
      {
        id: "leak",
        title: "The leak test",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "Before each publish, a leak test checks every file and stops the run if a private name or ID you haven't listed would appear. Tallied never writes a commit's email address anywhere. Tallied's README, under Your privacy, has the exact rule and its narrow exceptions.",
          },
        ],
      },
      {
        id: "logs",
        title: "Run logs on a public repo",
        need: "understand",
        blocks: [
          {
            kind: "p",
            text: "On a public repo the run's log is public too. Private names and IDs of three characters or more are masked there.",
          },
        ],
      },
    ],
  },
  {
    id: "cards",
    title: "Cards",
    intro: "Eight cards, each in a wide and a narrow size, published to your site every day.",
    sections: [
      {
        id: "eight",
        title: "The eight cards",
        need: "understand",
        blocks: [
          {
            kind: "cards",
            rows: [
              {
                name: CARD_TITLES.profile,
                about: "Commits in the past year, PRs merged, reviews, your streak, top languages and trophies",
              },
              { name: CARD_TITLES.languages, about: "Your top languages by lines you changed" },
              { name: CARD_TITLES.activity, about: "Your year as tally marks, with active days and streaks" },
              { name: CARD_TITLES.rhythm, about: "When you work: busiest hour and weekday, and your coding sessions" },
              {
                name: CARD_TITLES["pull-requests"],
                about: "PRs merged and closed, reviews given, and how fast they move",
              },
              { name: CARD_TITLES["commit-style"], about: "Typical commit size, commit types and message habits" },
              {
                name: CARD_TITLES.projects,
                about: "Active and quiet projects, stars, followers, releases and how much of your work is tests",
              },
              {
                name: CARD_TITLES.split,
                about: "How your work splits between public and private repos, with no private names",
              },
            ],
          },
        ],
      },
      {
        id: "look",
        title: "Change the look",
        need: "change",
        blocks: [
          {
            kind: "p",
            text: "Three layouts and twelve presets, each in light and dark; any layout works with any preset. Try them in the Card studio, then set them in Settings › Cards, which also picks the profile card's trophies, or in tallied.yml:",
          },
          {
            kind: "code",
            file: "tallied.yml",
            text: "cards:\n  layout: ledger # signal, instrument or ledger\n  preset: deep-sea\n  mode: auto # or light, or dark",
          },
        ],
      },
    ],
  },
  {
    id: "trouble",
    title: "Troubleshooting",
    intro: "Start here when something looks wrong. Lines marked On your page are about yours, right now.",
    badge: (s) => {
      const n = toDo(s);
      return n === 0 ? undefined : { text: `${n} to do`, tone: "warn" };
    },
    sections: [
      {
        id: "waiting",
        title: "A change is waiting",
        need: "fix",
        applies: (s) => (s.live?.waiting === undefined ? undefined : s.live.waiting.length > 0),
        blocks: [
          { kind: "warn", say: waitingLine },
          {
            kind: "p",
            text: "Changes that would publish more wait for one run you start by hand. Signed in, the Overview lists them, with Approve and run.",
          },
          { kind: "link", text: "Changes that wait for approval", topic: "settings", section: "approve" },
        ],
      },
      {
        id: "missing",
        title: "Today's update didn't come",
        need: "fix",
        blocks: [
          {
            kind: "mine",
            say: (s) =>
              s.published === undefined
                ? undefined
                : s.published.stale
                  ? `Your page is late: ${s.published.text.toLowerCase()}.`
                  : `Not late yet: ${s.published.text.toLowerCase()}.${s.next === undefined ? "" : ` Next: ${s.next}.`}`,
          },
          { kind: "warn", say: refusedLine },
          {
            kind: "p",
            text: "Open your repo's Actions tab. A wake that wasn't due shows its other jobs as skipped, and its summary says why. GitHub may also have started the run late; the next wake catches up for three hours after your hour.",
          },
        ],
      },
      {
        id: "failed",
        title: "A run failed",
        need: "fix",
        blocks: [
          {
            kind: "p",
            text: "The failed run's log says why. It's tried again on the wakes in the three hours after your hour, then the next day. If the leak test stopped it, nothing was published.",
          },
        ],
      },
      {
        id: "alarm",
        title: "The freshness alarm emailed me",
        need: "fix",
        blocks: [
          {
            kind: "p",
            text: "If nothing publishes for more than 36 hours, the freshness alarm's next daily run fails, so GitHub emails you within about two days. Running the workflow by hand publishes at once. A new hour that only starts the next day can set it off once.",
          },
        ],
      },
    ],
  },
];

/** The plain text a section is searched by: its title and every fixed line in it (not the lines from the setup). */
export function sectionText(section: Section): string {
  const parts = [section.title];
  for (const block of section.blocks) {
    if (block.kind === "p") parts.push(block.text);
    else if (block.kind === "code") parts.push(block.text);
    else if (block.kind === "steps") parts.push(...block.items);
    else if (block.kind === "table") parts.push(...block.head, ...block.rows.flat());
    else if (block.kind === "cards") parts.push(...block.rows.flatMap((r) => [r.name, r.about]));
    else if (block.kind === "link") parts.push(block.text);
  }
  return parts.join("\n").replaceAll("`", "");
}
