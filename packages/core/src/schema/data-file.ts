// The schema of tallied.json, the data file every output reads: daily rows per group and per shown repo. Rows are
// sparse: a day with no activity has no row. Private work counts in full in every total; what the file must never hold
// is a name or identifier the user hasn't chosen to show. publish() (publish/publish.ts) builds it, and leakTest()
// (publish/leak-test.ts) checks it.
import Type from "typebox";
import {
  AnonymousNumber,
  AnonymousShow,
  Count,
  GroupLabel,
  IsoDate,
  IsoDateTime,
  OwnerLogin,
  PlainText,
  PublicRepoName,
  RepoNodeId,
  SchemaVersion,
  SourceLabel,
  TimeZone,
} from "./fields.ts";

const RepoKey = Type.String({
  pattern: "^r[1-9][0-9]{0,4}$",
  description: "A repo's key within this file (r1, r2, ...).",
});

const LanguageLines = Type.Object(
  {
    name: PlainText(100, "A language name from GitHub Linguist's list, or Other; still escaped wherever it's shown."),
    added: Count,
    removed: Count,
  },
  { additionalProperties: false },
);

const Languages = Type.Array(LanguageLines, { maxItems: 200 });

const activity = {
  commits: Count,
  prsOpened: Count,
  prsMerged: Count,
  reviews: Count,
  issuesOpened: Count,
  linesAdded: Count,
  linesRemoved: Count,
};

const GroupDay = Type.Object(
  {
    date: IsoDate,
    group: Type.Union([GroupLabel, Type.Null()], { description: "A group's label, or null for all groups together." }),
    ...activity,
    languages: Languages,
  },
  { additionalProperties: false },
);

// A shown repo's day. An anonymous row whose show level is "counts" has no lines fields at all, so what a row shows is
// visible in the file's shape.
const RepoDay = Type.Object(
  {
    date: IsoDate,
    repo: RepoKey,
    commits: Count,
    prsOpened: Count,
    prsMerged: Count,
    reviews: Count,
    issuesOpened: Count,
    linesAdded: Type.Optional(Count),
    linesRemoved: Type.Optional(Count),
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
      name: Type.String({ pattern: "^Private project [1-9][0-9]{0,2}$" }),
    },
    { additionalProperties: false },
  ),
]);

// The publishing settings in force when this file was made: IDs, labels and levels only, all already public in
// tallied.yml. They're meant to be read back from the deployed file by the next run as its baseline for what may be
// shown; that file is untrusted, so the baseline may only ever narrow what is shown.
const ApprovedSettings = Type.Object(
  {
    sources: Type.Array(SourceLabel, { maxItems: 99 }),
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
