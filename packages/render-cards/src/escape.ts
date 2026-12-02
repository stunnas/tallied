// The escaping module: every piece of outside text (repo names, language names, labels, user template output) goes
// into SVG or HTML through these two functions, so it's shown as text and never read as markup. The output is valid
// in both XML and HTML: the five special characters become entities, line breaks and tabs in attributes become
// character references (an XML parser would otherwise turn them into spaces), and characters XML can't hold at all
// (most C0 controls, unpaired surrogates, U+FFFE and U+FFFF) become U+FFFD, the replacement character. Text that
// passed core's published-text check has none of those, but this module doesn't rely on that check.

const NOT_XML =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: finding control characters is this pattern's job.
  /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const TEXT: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\r": "&#13;" };
const ATTRIBUTE: Record<string, string> = {
  ...TEXT,
  '"': "&quot;",
  "'": "&apos;",
  "\t": "&#9;",
  "\n": "&#10;",
};

/** Text that may go between tags: `<text>`, `<title>`, `<style>` and HTML elements alike. */
export function escapeText(text: string): string {
  return replaceable(text).replace(/[&<>\r]/g, (c) => TEXT[c] ?? c);
}

/** Text that may go inside a quoted attribute value, with either kind of quote. */
export function escapeAttribute(text: string): string {
  return replaceable(text).replace(/[&<>"'\t\n\r]/g, (c) => ATTRIBUTE[c] ?? c);
}

/** True when the text holds a character XML can't represent at all. */
export function hasNonXmlCharacter(text: string): boolean {
  NOT_XML.lastIndex = 0;
  return NOT_XML.test(text);
}

function replaceable(text: string): string {
  return text.replace(NOT_XML, "�");
}
