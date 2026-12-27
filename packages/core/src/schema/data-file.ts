// The schema of tallied.json, the data file every output reads: daily rows per group and per shown repo. Rows are
// sparse: a day with no activity has no row. publish() (publish/publish.ts) builds it under the rule in
// publish/exposure.ts, and leakTest() (publish/leak-test.ts) checks it.
import Type from "typebox";
import {
  COMMIT_SIZE_BIN_TEXT,
  COMMIT_SIZE_BINS,
  COMMIT_TYPE_KEYS,
  type CommitType,
  SESSION_GAP_MINUTES,
  SESSION_LENGTH_BIN_TEXT,
  SESSION_LENGTH_BINS,
  SUBJECT_LENGTH_BIN_TEXT,
  SUBJECT_LENGTH_BINS,
} from "../commits/commit-style.ts";
import { DURATION_HOUR_BIN_TEXT, DURATION_HOUR_BINS, REVIEW_OUTCOMES, type ReviewOutcome } from "../prs/pr-flow.ts";
import {
  ANONYMOUS_LABEL_PATTERN,
  AnonymousNumber,
  AnonymousShow,
  COUNT_BOUNDS,
  Count,
  GroupLabel,
  ISO_DATE_PATTERN,
  IsoDate,
  IsoDateTime,
  LanguageName,
  OwnerLogin,
  PublicRepoName,
  RepoFingerprint,
  RepoNodeId,
  RetiredNumber,
  SchemaVersion,
  SourceLabel,
  SourceSecret,
  TimeZone,
} from "./fields.ts";

const RepoKey = Type.String({
  pattern: "^r[1-9][0-9]{0,4}$",
  description: "A repo's key within this file (r1, r2, ...).",
});

const LanguageLines = Type.Object(
  {
    name: LanguageName,
    added: Count,
    removed: Count,
  },
  { additionalProperties: false },
);

const Languages = Type.Array(LanguageLines, { maxItems: 200 });

const counts = {
  commits: Count,
  prsOpened: Count,
  prsMerged: Count,
  reviews: Count,
  issuesOpened: Count,
};

const lines = { linesAdded: Count, linesRemoved: Count, importedAdded: Count, importedRemoved: Count };

const activity = { ...counts, ...lines };

const CommitHours = Type.Record(Type.String({ pattern: "^(?:[0-9]|1[0-9]|2[0-3])$" }), Count, {
  additionalProperties: false,
  description: 'Commits by hour of the day in the file\'s time zone, keyed "0" to "23"; an hour with none is left out.',
});

const CommitTypes = Type.Object(
  Object.fromEntries(COMMIT_TYPE_KEYS.map((type) => [type, Type.Optional(Count)])) as Record<
    CommitType,
    Type.TOptional<typeof Count>
  >,
  {
    additionalProperties: false,
    description:
      "Commits by Conventional Commit type, none for any other subject and every merge; a type with no commits is left out.",
  },
);

const CommitSizes = Type.Array(Count, {
  minItems: COMMIT_SIZE_BINS.length,
  maxItems: COMMIT_SIZE_BINS.length,
  description: `Non-merge commits by counted lines changed (a commit with none is in no bin): ${COMMIT_SIZE_BIN_TEXT}.`,
});

const SubjectLengths = Type.Array(Count, {
  minItems: SUBJECT_LENGTH_BINS.length,
  maxItems: SUBJECT_LENGTH_BINS.length,
  description: `Non-merge commits by subject length in characters: ${SUBJECT_LENGTH_BIN_TEXT}. Only the bin is kept, never the subject.`,
});

const SessionLengths = Type.Array(Count, {
  minItems: SESSION_LENGTH_BINS.length,
  maxItems: SESSION_LENGTH_BINS.length,
  description: `Those sessions by length, from first commit to last: ${SESSION_LENGTH_BIN_TEXT}.`,
});

/** A sparse count record keyed by bin, "0" to count - 1, with empty bins left out. */
const binRecord = (count: number, description: string) =>
  Type.Record(Type.String({ pattern: `^[0-${count - 1}]$` }), Count, { additionalProperties: false, description });

// PR flow and review depth (prs/pr-flow.ts has the rules). Unlike the commit fields, each is left out of a row that has
// none, and a missing field means zero: most days have no PRs or reviews, and this keeps the file small.
const prCounts = {
  prsClosed: Type.Optional(Type.Integer({ ...COUNT_BOUNDS, description: "The user's PRs closed without merging." })),
  prMergeHours: Type.Optional(
    binRecord(
      DURATION_HOUR_BINS.length,
      `The user's PRs merged, by hours from opening to merge, keyed by bin: ${DURATION_HOUR_BIN_TEXT}.`,
    ),
  ),
  prFirstReviewHours: Type.Optional(
    binRecord(
      DURATION_HOUR_BINS.length,
      `The user's PRs first reviewed by someone else, by hours from becoming ready, keyed by bin: ${DURATION_HOUR_BIN_TEXT}. A collaborator's timing: present only with settings.firstReviewTimes, and never in a private repo's own rows.`,
    ),
  ),
  reviewOutcomes: Type.Optional(
    Type.Object(
      Object.fromEntries(REVIEW_OUTCOMES.map((outcome) => [outcome, Type.Optional(Count)])) as Record<
        ReviewOutcome,
        Type.TOptional<typeof Count>
      >,
      { additionalProperties: false, description: "The user's reviews by outcome." },
    ),
  ),
  reviewComments: Type.Optional(Type.Integer({ ...COUNT_BOUNDS, description: "Comments in the user's reviews." })),
  reviewResponseHours: Type.Optional(
    binRecord(
      DURATION_HOUR_BINS.length,
      `The user's first reviews of PRs, by hours from the PR becoming ready, keyed by bin: ${DURATION_HOUR_BIN_TEXT}.`,
    ),
  ),
};

const PrSizes = Type.Array(Count, {
  minItems: COMMIT_SIZE_BINS.length,
  maxItems: COMMIT_SIZE_BINS.length,
  description: `The user's PRs opened, by lines added plus removed (a PR with none is in no bin): ${COMMIT_SIZE_BIN_TEXT}.`,
});

const Releases = Type.Integer({
  ...COUNT_BOUNDS,
  description: "Releases the user published, in repos a source owns; left out of a row with none.",
});

const TestLines = Type.Integer({
  ...COUNT_BOUNDS,
  description:
    "Of linesAdded plus linesRemoved, the lines in test files (test directories, and files named like tests); left out of a row with none.",
});

// Commit style a row at every show level carries.
const commitCounts = {
  commitHours: CommitHours,
  commitTypes: CommitTypes,
  subjectLengths: SubjectLengths,
  sessions: Type.Integer({
    ...COUNT_BOUNDS,
    description: `Sessions starting this day: runs of commits with no gap over ${SESSION_GAP_MINUTES} minutes.`,
  }),
  sessionMinutes: Type.Integer({
    ...COUNT_BOUNDS,
    description: "The minutes from each of those sessions' first commit to its last, summed.",
  }),
  sessionLengths: SessionLengths,
};

const GroupDay = Type.Object(
  {
    date: IsoDate,
    group: Type.Union([GroupLabel, Type.Null()], { description: "A group's label, or null for all groups together." }),
    ...activity,
    ...commitCounts,
    commitSizes: CommitSizes,
    ...prCounts,
    prSizes: Type.Optional(PrSizes),
    releases: Type.Optional(Releases),
    testLines: Type.Optional(TestLines),
    languages: Languages,
  },
  { additionalProperties: false },
);

// A shown repo's day. What a row shows is visible in the file's shape: an anonymous row at show level "counts" has no
// lines fields, commit or PR sizes or test lines, and one at "counts" or "lines" has no languages.
const RepoDay = Type.Object(
  {
    date: IsoDate,
    repo: RepoKey,
    ...counts,
    linesAdded: Type.Optional(Count),
    linesRemoved: Type.Optional(Count),
    importedAdded: Type.Optional(Count),
    importedRemoved: Type.Optional(Count),
    ...commitCounts,
    commitSizes: Type.Optional(CommitSizes),
    ...prCounts,
    prSizes: Type.Optional(PrSizes),
    releases: Type.Optional(Releases),
    testLines: Type.Optional(TestLines),
    languages: Type.Optional(Languages),
  },
  { additionalProperties: false },
);

const Repo = Type.Union([
  Type.Object(
    {
      key: RepoKey,
      kind: Type.Enum(["public", "named"], { description: "A public repo, or a private one the user named." }),
      name: PublicRepoName,
      id: Type.Optional(
        Type.String({
          ...RepoNodeId,
          description:
            "A public repo's node ID, which isn't secret: the next run tells by it whether this repo has gone private since. Never present on a named private repo's entry.",
        }),
      ),
      stars: Type.Optional(Type.Integer({ ...COUNT_BOUNDS, description: "Its stars when the file was made." })),
      forks: Type.Optional(Type.Integer({ ...COUNT_BOUNDS, description: "Its forks when the file was made." })),
      created: Type.Optional(
        Type.String({ pattern: ISO_DATE_PATTERN, description: "The day it was created, in the file's time zone." }),
      ),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      key: RepoKey,
      kind: Type.Literal("anonymous"),
      name: Type.String({ pattern: ANONYMOUS_LABEL_PATTERN }),
    },
    { additionalProperties: false },
  ),
]);

// The publishing settings in force when this file was made: IDs, numbers, labels, levels and secret names only, all
// already public in tallied.yml and the workflow. The next run reads them back from the file deployed to Pages
// (packages/action/src/baseline.ts) as the approved settings; that file is untrusted, so they may only ever narrow what
// is shown. A source is approved by its label, kind and secret name together, so pointing a label at another secret
// counts as a new source. A group whose only active repo is private is approved by its label and a fingerprint, a keyed
// hash no one without the key can work out (publish/private-groups.ts), never by the repo's ID. That is the one list
// here that lets a run show more, and it's safe only because a forged entry can't match a fingerprint without the key.
const ApprovedSettings = Type.Object(
  {
    sources: Type.Array(
      Type.Object(
        { label: SourceLabel, kind: Type.Literal("github"), secret: SourceSecret },
        { additionalProperties: false },
      ),
      { maxItems: 99 },
    ),
    groups: Type.Array(Type.Object({ label: GroupLabel }, { additionalProperties: false }), { maxItems: 20 }),
    privateGroups: Type.Array(
      Type.Object({ label: GroupLabel, fingerprint: RepoFingerprint }, { additionalProperties: false }),
      {
        maxItems: 20,
        description:
          "The groups published while their only active repo is private, each with a fingerprint: a keyed hash of the group's label and that repo's ID, never the ID. Another private repo there waits for approval again.",
      },
    ),
    anonymousRows: Type.Array(
      Type.Object({ id: RepoNodeId, number: AnonymousNumber, show: AnonymousShow }, { additionalProperties: false }),
      { maxItems: 500 },
    ),
    retiredNumbers: Type.Array(RetiredNumber, {
      maxItems: 500,
      description:
        "Removed anonymous rows' numbers, which no row may use again; the next run refuses a tallied.yml whose list leaves one of them out.",
    }),
    namedRepos: Type.Array(RepoNodeId, { maxItems: 500 }),
    namedOwners: Type.Array(OwnerLogin, { maxItems: 100 }),
    showCount: Type.Boolean(),
    firstReviewTimes: Type.Boolean(),
    splitCard: Type.Boolean({
      description:
        "Whether the Split card, public against private, is published: true once the Tallied repo's owner has approved its first publish.",
    }),
    contributionsElsewhere: Type.Boolean({
      description:
        "Whether contributions elsewhere are on: true once the Tallied repo's owner has approved them. `elsewhere` is still left out of a run where a source reads a private repo.",
    }),
  },
  { additionalProperties: false },
);

export const DataFileSchema = Type.Object(
  {
    schemaVersion: SchemaVersion,
    generatedAt: IsoDateTime,
    timezone: TimeZone,
    timezoneSet: Type.Boolean({
      description: "Whether tallied.yml sets timezone; false while the file counts in the UTC default.",
    }),
    settings: ApprovedSettings,
    privateRepos: Type.Optional(
      Type.Integer({
        minimum: 0,
        maximum: 1_000_000,
        description: "How many private repos were counted; present only when settings.showCount is true.",
      }),
    ),
    followers: Type.Optional(
      Type.Integer({ ...COUNT_BOUNDS, description: "The user's followers when the file was made." }),
    ),
    visibility: Type.Optional(
      Type.Object(
        {
          madePublic: Type.Array(
            Type.Object(
              {
                number: Type.Integer({
                  ...AnonymousNumber,
                  description: 'The N of the "Private project N" row it had in the last publish.',
                }),
                name: PublicRepoName,
              },
              { additionalProperties: false },
            ),
            {
              maxItems: 500,
              description:
                "Each repo that was an anonymous row in the last publish and is now public, shown by name in this file: the row's number and its name.",
            },
          ),
          madePrivate: Type.Integer({
            minimum: 0,
            maximum: 5000,
            description:
              "How many repos the last publish listed as public, by node ID, that GitHub now says are private: a count, never a name.",
          }),
        },
        {
          additionalProperties: false,
          description: "Repos whose visibility on GitHub changed since the last publish; present only when one did.",
        },
      ),
    ),
    heldGroups: Type.Optional(
      Type.Array(GroupLabel, {
        minItems: 1,
        maxItems: 20,
        description:
          "The groups this run held for approval, by label, because each one's only active repo is private: they're listed in settings.groups with no daily rows until the owner approves. Present only when the run held one.",
      }),
    ),
    elsewhere: Type.Optional(
      Type.Array(
        Type.Object(
          { date: IsoDate, contributions: Type.Integer({ ...COUNT_BOUNDS, minimum: 1 }) },
          { additionalProperties: false },
        ),
        {
          maxItems: 400,
          description:
            "The user's contributions in private repos no source reads, per UTC day over the past year, from GitHub's contribution calendar: counts only, days with none left out. Present only when settings.contributionsElsewhere is true.",
        },
      ),
    ),
    repos: Type.Array(Repo, { maxItems: 5000 }),
    days: Type.Array(GroupDay, { maxItems: 400_000 }),
    repoDays: Type.Array(RepoDay, { maxItems: 2_000_000 }),
  },
  {
    additionalProperties: false,
    title: "Tallied data file",
    description: "tallied.json: daily activity by group and by shown repo, as published.",
  },
);

export type DataFile = Type.Static<typeof DataFileSchema>;
export type GroupDayRow = Type.Static<typeof GroupDay>;
export type RepoDayRow = Type.Static<typeof RepoDay>;
export type DataFileRepo = Type.Static<typeof Repo>;
