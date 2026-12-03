// The schema of tallied.json, the data file every output reads: daily rows per group and per shown repo. Rows are
// sparse: a day with no activity has no row. publish() (publish/publish.ts) builds it under the rule in
// publish/exposure.ts, and leakTest() (publish/leak-test.ts) checks it.
import Type from "typebox";
import { COMMIT_SIZE_BINS } from "../commits/commit-style.ts";
import {
  ANONYMOUS_LABEL_PATTERN,
  AnonymousNumber,
  AnonymousShow,
  Count,
  GroupLabel,
  IsoDate,
  IsoDateTime,
  LanguageName,
  OwnerLogin,
  PublicRepoName,
  RepoNodeId,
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

const CommitHours = Type.Array(Count, {
  minItems: 24,
  maxItems: 24,
  description: "Commits by hour of the day in the file's time zone, from midnight.",
});

const CommitTypes = Type.Object(
  {
    feat: Type.Optional(Count),
    fix: Type.Optional(Count),
    docs: Type.Optional(Count),
    style: Type.Optional(Count),
    refactor: Type.Optional(Count),
    perf: Type.Optional(Count),
    test: Type.Optional(Count),
    build: Type.Optional(Count),
    ci: Type.Optional(Count),
    chore: Type.Optional(Count),
    revert: Type.Optional(Count),
    none: Type.Optional(Count),
  },
  {
    additionalProperties: false,
    description: "Commits by Conventional Commit type, none for any other subject; a type with no commits is left out.",
  },
);

const CommitSizes = Type.Array(Count, {
  minItems: COMMIT_SIZE_BINS.length,
  maxItems: COMMIT_SIZE_BINS.length,
  description: "Non-merge commits by lines changed: 1-9, 10-49, 50-199, 200-999, 1,000-5,000, over 5,000.",
});

// Commit style a row at every show level carries.
const commitCounts = {
  commitHours: CommitHours,
  commitTypes: CommitTypes,
  sessions: Type.Integer({
    minimum: 0,
    maximum: 1_000_000_000,
    description: "Sessions starting this day: runs of commits with no gap over two hours.",
  }),
  sessionMinutes: Type.Integer({
    minimum: 0,
    maximum: 1_000_000_000,
    description: "The minutes from each of those sessions' first commit to its last, summed.",
  }),
};

const GroupDay = Type.Object(
  {
    date: IsoDate,
    group: Type.Union([GroupLabel, Type.Null()], { description: "A group's label, or null for all groups together." }),
    ...activity,
    ...commitCounts,
    commitSizes: CommitSizes,
    languages: Languages,
  },
  { additionalProperties: false },
);

// A shown repo's day. What a row shows is visible in the file's shape: an anonymous row at show level "counts" has no
// lines fields or commit sizes, and one at "counts" or "lines" has no languages.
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
// counts as a new source.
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
    anonymousRows: Type.Array(
      Type.Object({ id: RepoNodeId, number: AnonymousNumber, show: AnonymousShow }, { additionalProperties: false }),
      { maxItems: 500 },
    ),
    namedRepos: Type.Array(RepoNodeId, { maxItems: 500 }),
    namedOwners: Type.Array(OwnerLogin, { maxItems: 100 }),
    showCount: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const DataFileSchema = Type.Object(
  {
    schemaVersion: SchemaVersion,
    generatedAt: IsoDateTime,
    timezone: TimeZone,
    settings: ApprovedSettings,
    privateRepos: Type.Optional(
      Type.Integer({
        minimum: 0,
        maximum: 1_000_000,
        description: "How many private repos were counted; present only when settings.showCount is true.",
      }),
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
