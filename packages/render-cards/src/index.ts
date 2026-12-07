export { baseline, Line, type LinePart } from "./card/components.tsx";
export type { CardText } from "./card/fonts.ts";
export {
  CARD_LAYOUTS,
  CARD_WIDTHS,
  type CardLayout,
  type CardLook,
  CardRefusedError,
  type CardSpec,
  type CardWidth,
  FRAME_RADIUS,
  LANGUAGE_COLOR_SOURCES,
  LANGUAGE_LOGO_RULES,
  LANGUAGE_MARKS,
  type LanguageColorSource,
  type LanguageLogoRule,
  type LanguageLogoTable,
  type LanguageMark,
  type Layout,
  type LayoutContext,
  type RenderedCard,
  renderCard,
} from "./card/render.tsx";
export {
  CARD,
  CARD_MODES,
  type CardMode,
  COLOR_ROLES,
  type ColorRole,
  colorRole,
  colors,
  FAMILY_TOKEN,
  type FaceRole,
  faceFamilies,
  faceRoleOf,
  type Mode,
  PRESETS,
  type Preset,
  px as tokenPx,
  RADIUS,
  SPACE,
  STYLES,
  TYPE_STYLES,
  type TypeStyle,
  themeCss,
  tokenColor,
  tokenExtensions,
  tokenValue,
} from "./card/theme.ts";
export { type ActivityFigures, activityCard } from "./cards/activity.tsx";
export { type CommitStyleFigures, type CountRange, commitStyleCard } from "./cards/commit-style.tsx";
export { LANGUAGE_LOGOS, type LanguageLogo } from "./cards/language-logos.ts";
export { type LanguagesFigures, languagesCard } from "./cards/languages.tsx";
export { LANGUAGE_COLORS, type ProfileFigures, type ProfileLook, profileCard } from "./cards/profile.tsx";
export { type ProjectsFigures, projectsCard } from "./cards/projects.tsx";
export { type HourRange, type PullRequestsFigures, pullRequestsCard } from "./cards/pull-requests.tsx";
export { type RhythmFigures, rhythmCard } from "./cards/rhythm.tsx";
export { PRESET_COLORED } from "./cards/shared/language-colors.ts";
export { type SplitFigures, type SplitSide, splitCard } from "./cards/split.tsx";
export { type IconShape, TROPHY_ICONS } from "./cards/trophy-icons.ts";
export { type TrophyTileFigures, trophyTile } from "./cards/trophy-tile.tsx";
export {
  FONT_DATA_URL,
  MAX_CARD_BYTES,
  MAX_DEPTH,
  MAX_ELEMENTS,
  MAX_FONT_URL_CHARS,
} from "./check/allow.ts";
export { type CardCheck, type CheckOptions, checkCard, checkUserCss } from "./check/check-card.ts";
export type { CardRule, CardViolation } from "./check/violations.ts";
export { escapeAttribute, escapeText, unescapeAttribute } from "./escape.ts";
export { fromBase64, toBase64 } from "./fonts/base64.ts";
export { sha256Hex } from "./fonts/digest.ts";
export {
  chooseFace,
  type FaceChoice,
  type FaceRequest,
  FONT_FAMILIES,
  type FontFiles,
  readFontFile,
  type SubsetFace,
  subsetFace,
} from "./fonts/faces.ts";
export { type FontFace, fontFace } from "./fonts/font-face.ts";
export { type GitHubSourceOptions, githubSource, type RemoteSource } from "./fonts/remote.ts";
export { type SubsetOptions, subsetFont } from "./fonts/subset.ts";
export { type CardNode, type Child, renderSvg } from "./jsx/render.ts";
export { ELLIPSIS, FALLBACK_EM, type Fitted, fit, graphemes, type Run, runs, width } from "./text/measure.ts";
export { loadShaper, type Shaped, type Shaper } from "./text/shape.ts";
