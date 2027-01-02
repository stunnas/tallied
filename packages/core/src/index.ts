export { type ActivityFigures, activityFigures } from "./cards/activity.ts";
export { type CommitStyleFigures, type CountRange, commitStyleFigures } from "./cards/commit-style.ts";
export { type LanguagesFigures, languagesFigures } from "./cards/languages.ts";
export { type ProfileFigures, profileFigures } from "./cards/profile.ts";
export { type ProjectsFigures, projectsFigures } from "./cards/projects.ts";
export { type HourRange, type PullRequestsFigures, pullRequestsFigures } from "./cards/pull-requests.ts";
export { type RhythmFigures, rhythmFigures } from "./cards/rhythm.ts";
export { type CardScope, type ResolvedScope, resolveCardScope, type ScopeLabel } from "./cards/scope.ts";
export { type SplitFigures, type SplitSide, splitFigures } from "./cards/split.ts";
export { CARD_LANGUAGES, pastYear } from "./cards/year.ts";
export {
  COMMIT_SIZE_BIN_TEXT,
  COMMIT_SIZE_BINS,
  COMMIT_SIZE_RANGES,
  COMMIT_TYPE_KEYS,
  COMMIT_TYPES,
  type CommitTime,
  type CommitType,
  commitTypeOf,
  type DaySessions,
  IMPORT_THRESHOLD,
  SESSION_GAP_MINUTES,
  SESSION_LENGTH_BIN_TEXT,
  SESSION_LENGTH_BINS,
  SESSION_LENGTH_RANGES,
  SUBJECT_LENGTH_BIN_TEXT,
  SUBJECT_LENGTH_BINS,
  SUBJECT_LENGTH_RANGES,
  sessionLengthBin,
  sessionsByDate,
  sizeBin,
  subjectLengthBin,
} from "./commits/commit-style.ts";
export { CATCH_UP_MS, dayFormatter, hourFormatter, hourLabel, lastScheduled } from "./dates/day.ts";
export {
  byLinesChanged,
  dataFileLanguages,
  type LanguageLineCount,
  sumLanguageLines,
} from "./languages/language-lines.ts";
export {
  countedLanguage,
  isKnownLanguage,
  languageColor,
  languageOfPath,
  OTHER_LANGUAGE,
  publishedLanguage,
} from "./languages/languages.ts";
export { MAX_CHECKED_PATH, type SkippedPath, skippedPath } from "./languages/paths.ts";
export { isTestPath } from "./languages/test-paths.ts";
export {
  type ActivityCounts,
  activityCounts,
  type LanguageSettings,
  type LanguageShare,
  type LanguagesOverTime,
  type LinesAndLanguages,
  languagesOverTime,
  linesAndLanguages,
} from "./metrics/core-metrics.ts";
export {
  type PrFlowMetric,
  prFlow,
  type ReviewDepthMetric,
  reviewDepth,
  type TimeBin,
  type TimeBins,
} from "./metrics/pr-and-review.ts";
export {
  DORMANT_AFTER_DAYS,
  type MonthCount,
  type ProjectLife,
  type ProjectLifeRepo,
  type ProjectState,
  projectLife,
  type Reach,
  type Releases,
  reach,
  releases,
  type TestShare,
  testShare,
} from "./metrics/reach-and-life.ts";
export type { CountBin, MetricScope, MetricSpan, SizeBin } from "./metrics/scope.ts";
export {
  type Calendar,
  type CommitStyleSummary,
  calendar,
  commitStyle,
  type Sessions,
  type Streaks,
  sessions,
  streaks,
  type TimePatterns,
  timePatterns,
} from "./metrics/time-and-style.ts";
export {
  addPrFlow,
  addPrFlowInto,
  DURATION_HOUR_BINS,
  DURATION_HOUR_RANGES,
  firstReviewsPublished,
  hourBin,
  type MutablePrFlow,
  type PrFlow,
  prSizes,
  REVIEW_OUTCOMES,
  type ReviewOutcome,
  reviewOutcome,
} from "./prs/pr-flow.ts";
export {
  ACTIVITY_FIELDS,
  type Activity,
  addCommitStyle,
  type Collected,
  type CollectedDay,
  type CollectedRepo,
  type CommitStyle,
  type CommitStyleTotals,
  type ElsewhereDay,
  emptyActivity,
  emptyCommitStyle,
  type LanguageLines,
  LINE_FIELDS,
  ownerOf,
  shortName,
} from "./publish/collected.ts";
export { type Exposure, planExposure } from "./publish/exposure.ts";
export {
  checkShape,
  type GroupApproval,
  NO_GROUP_APPROVAL,
  type ShapeRule,
  type ShapeViolation,
} from "./publish/leak-shape.ts";
export { type LeakInput, type LeakViolation, leakTest } from "./publish/leak-test.ts";
export { type LeakTerms, type OutputFile, scanText, type TextRule, type TextViolation } from "./publish/leak-text.ts";
export { numberReuseIssues } from "./publish/numbers.ts";
export {
  type Fingerprint,
  type GroupGate,
  gateGroups,
  type PrivateGroup,
  type SoleRepoGroup,
  soleRepoGroups,
} from "./publish/private-groups.ts";
export { exposureOf, type PublishedGroups, publish } from "./publish/publish.ts";
export { addCounts } from "./publish/sparse.ts";
export type { LastPublish, VisibilityChanges } from "./publish/visibility.ts";
export {
  type ApprovedSettings,
  describeChange,
  narrowToApproved,
  type WideningChange,
  wideningChanges,
} from "./publish/widening.ts";
export {
  type AnonymousShowLevel,
  CARD_LANGUAGE_COLORS,
  CARD_LANGUAGE_LOGOS,
  CARD_LANGUAGE_MARKS,
  CARD_LAYOUTS,
  CARD_MODES,
  CARD_NAMES,
  CARD_PRESET_COLORED,
  CARD_PRESETS,
  type Config,
  type ConfigGroup,
  ConfigSchema,
  DEFAULTS,
  LANGUAGES_MIN_SHARE_RANGE,
  LANGUAGES_TOP_RANGE,
  MAX_GROUPS,
  MAX_HIDDEN_LANGUAGES,
  MAX_LANGUAGE_COLOR_OVERRIDES,
  MAX_SCOPED_CARDS,
  type ResolvedConfig,
  resolveConfig,
  type ScopedCard,
} from "./schema/config.ts";
export {
  type DataFile,
  type DataFileRepo,
  DataFileSchema,
  type GroupDayRow,
  type RepoDayRow,
} from "./schema/data-file.ts";
export {
  ANONYMOUS_SHOW_LEVELS,
  anonymousLabel,
  anonymousLabelNumber,
  FINGERPRINT_LENGTH,
  GITHUB_LOGIN,
  MAX_ANONYMOUS_NUMBER,
  PUBLIC_REPO_NAME,
  REPO_NODE_ID,
} from "./schema/fields.ts";
export type { Issue, Parsed } from "./schema/issues.ts";
export {
  LOOK_FILE_PATH,
  type LookFile,
  type LookFileRead,
  LookFileSchema,
  lookFile,
  lookFileText,
  MAX_LOOK_FILE_BYTES,
  readLookFile,
} from "./schema/look-file.ts";
// tallied.yml's reader and editor have entry points of their own (@tallied/core/read-config and
// @tallied/core/edit-config), not this index: a browser script that imports the index then never carries the YAML
// library unless it reads tallied.yml itself.
export { type DataFileRead, MAX_DATA_FILE_BYTES, readDataFile } from "./schema/read-data-file.ts";
export { isCalendarDate } from "./schema/rules.ts";
export { checkVersion, fileVersion, SCHEMA_VERSION, type VersionCheck } from "./schema/version.ts";
export {
  MIN_LINES,
  MIN_SAMPLE,
  SHOWN_TROPHIES,
  shownTrophies,
  TROPHY_CARDS,
  TROPHY_GUIDE,
  TROPHY_IDS,
  type Trophy,
  type TrophyCard,
  type TrophyGuide,
  type TrophySetting,
  trophies,
} from "./trophies/trophies.ts";
