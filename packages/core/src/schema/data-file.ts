// The schema of tallied.json, the data file every output reads. Rows are sparse: a day with no activity has no row.
// It is published, so it must hold only what the private-detail rules allow; publish() (publish/publish.ts) builds it
// under those rules, and leakTest() (publish/leak-test.ts) checks it.
import Type from "typebox";
import {
  AnonymousShow,
  Count,
  GroupLabel,
  IsoDate,
  IsoDateTime,
  IsoMonth,
  OwnerLogin,
  PlainText,
  PrivateDetail,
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
    name: PlainText(100, "A language name, as detected; untrusted text, escaped wherever it's shown."),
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

const RepoDay = Type.Object({ date: IsoDate, repo: RepoKey, ...activity }, { additionalProperties: false });

const GroupMonth = Type.Object(
  {
    month: IsoMonth,
    group: Type.Union([GroupLabel, Type.Null()]),
    linesAdded: Count,
    linesRemoved: Count,
    languages: Languages,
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
    privateDetail: PrivateDetail,
    sources: Type.Array(SourceLabel, { maxItems: 99 }),
    groups: Type.Array(
      Type.Object({ label: GroupLabel, privateDetail: PrivateDetail }, { additionalProperties: false }),
      { maxItems: 20 },
    ),
    anonymousRows: Type.Array(Type.Object({ id: RepoNodeId, show: AnonymousShow }, { additionalProperties: false }), {
      maxItems: 500,
    }),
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
    months: Type.Array(GroupMonth, { maxItems: 20_000 }),
  },
  {
    additionalProperties: false,
    title: "Tallied data file",
    description: "tallied.json: daily activity by group and by shown repo, and monthly lines, as published.",
  },
);

export type DataFile = Type.Static<typeof DataFileSchema>;
export type GroupDayRow = Type.Static<typeof GroupDay>;
export type RepoDayRow = Type.Static<typeof RepoDay>;
export type GroupMonthRow = Type.Static<typeof GroupMonth>;
export type DataFileRepo = Type.Static<typeof Repo>;
