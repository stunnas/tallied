// The escaping module: every piece of outside text (repo names, language names, labels, user template output) goes
// into SVG through these two functions, so it's shown as text and never read as markup. escapeText escapes `&`, `<`
// and `>`, and a carriage return as a character reference; escapeAttribute also escapes both quotes, and tabs and
// line feeds as character references (an XML parser would otherwise turn them into spaces). Characters XML can't
// hold at all (most C0 controls, unpaired surrogates, U+FFFE and U+FFFF) become U+FFFD, the replacement character.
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

/** Text that may go between tags, such as in `<text>`, `<title>` or `<style>`. */
export function escapeText(text: string): string {
  return replaceable(text).replace(/[&<>\r]/g, (c) => TEXT[c] ?? c);
}

/** Text that may go inside a quoted attribute value, with either kind of quote. */
export function escapeAttribute(text: string): string {
  return replaceable(text).replace(/[&<>"'\t\n\r]/g, (c) => ATTRIBUTE[c] ?? c);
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
