// The escaping module: every piece of outside text (repo names, language names, labels, user template output) goes
// into SVG through these two functions, so it's shown as text and never read as markup. escapeText escapes `&`, `<`
// and `>`, and a carriage return as a character reference; escapeAttribute also escapes both quotes, and tabs and
// line feeds as character references (an XML parser would otherwise turn them into spaces). Characters XML can't
// hold at all (most C0 controls, unpaired surrogates, U+FFFE and U+FFFF) become U+FFFD, the replacement character.
// Both also remove the bidi control characters (BIDI_CONTROLS) and turn the paragraph separators U+2029 and U+0085 into
// spaces, so outside text can't reverse what's around it, end the isolation a layout puts it in, or start a new bidi
// paragraph; measure.ts's fit() and width() do the same (withoutBidiControls).
// Core's published-text check refuses the C0 controls but not the rest, and this module doesn't rely on it. The
// output is also safe in HTML text and quoted HTML attributes, though not in HTML's raw-text elements (`<style>` and
// `<script>` outside SVG), which don't decode entities.

const TEXT: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\r": "&#13;" };
const ATTRIBUTE: Record<string, string> = {
  ...TEXT,
  '"': "&quot;",
  "'": "&apos;",
  "\t": "&#9;",
  "\n": "&#10;",
};

/**
 * The bidi control characters in core's hidden-character list for published text (HIDDEN in
 * packages/core/src/schema/fields.ts; keep the two in step): the Arabic letter mark, the
 * left-to-right and right-to-left marks, embeddings and overrides (U+202A-202E) and isolates (U+2066-2069).
 */
const BIDI_CONTROLS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

/** `text` without BIDI_CONTROLS, and with U+2029 and U+0085, which end a bidi paragraph, as spaces. */
export function withoutBidiControls(text: string): string {
  return text.replace(BIDI_CONTROLS, "").replace(/[\u2029\u0085]/g, " ");
}

/** Text that may go between tags, such as in `<text>`, `<title>` or `<style>`. */
export function escapeText(text: string): string {
  return replaceable(withoutBidiControls(text)).replace(/[&<>\r]/g, (c) => TEXT[c] ?? c);
}

/** Text that may go inside a quoted attribute value, with either kind of quote. */
export function escapeAttribute(text: string): string {
  return replaceable(withoutBidiControls(text)).replace(/[&<>"'\t\n\r]/g, (c) => ATTRIBUTE[c] ?? c);
}

/** XML 1.0's Char production: the characters an XML document can hold. */
export function isXmlChar(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

/** Replaces each character XML can't hold with U+FFFD. Iterating by code point yields an unpaired surrogate alone. */
function replaceable(text: string): string {
  let out = "";
  for (const c of text) out += isXmlChar(c.codePointAt(0) ?? 0) ? c : "�";
  return out;
}
