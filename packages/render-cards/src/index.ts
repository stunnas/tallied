export {
  FONT_DATA_URL,
  MAX_CARD_BYTES,
  MAX_DEPTH,
  MAX_ELEMENTS,
  MAX_FONT_URL_CHARS,
} from "./check/allow.ts";
export { type CardCheck, type CheckOptions, checkCard, checkUserCss } from "./check/check-card.ts";
export type { CardRule, CardViolation } from "./check/violations.ts";
export { escapeAttribute, escapeText } from "./escape.ts";
