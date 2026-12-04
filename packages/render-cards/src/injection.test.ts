// The injection test, and the one description of it. Crafted repo names and user CSS go through a throwaway stub
// layout (stub-layout.ts), the escaping module and the card check: names must come out as plain text, and bad CSS
// must be refused with its rule. The first real card, rendered by renderCard, will replace the stub and must pass
// those layout cases unchanged; renderCard isn't in this test yet.
// The test also feeds the card check hand-written cards, each of which must fail with its rule or pass; one of the
// passing cards is shaped like a real card, from the default theme's values. The lists the check applies are in
// check/allow.ts and check/allow-css.ts.

import { describe, expect, test } from "bun:test";
import { card, expectPassed, expectRefused, FONT, OPTIONS, rules, SVG, XLINK } from "./card-test-support.ts";
import { MAX_CARD_BYTES, MAX_DEPTH, MAX_ELEMENTS, MAX_FONT_URL_CHARS } from "./check/allow.ts";
import { checkCard, checkUserCss } from "./check/check-card.ts";
import type { CardRule } from "./check/violations.ts";
import { parseXml, type XmlElement } from "./check/xml.ts";
import { bidiSafe, isXmlChar } from "./escape.ts";
import { renderStubCard, renderStubLayout } from "./stub-layout.ts";

/** A name as a card shows it: as bidiSafe leaves it, with characters XML can't hold as U+FFFD, as escape.ts says. */
function asShown(name: string): string {
  let out = "";
  for (const c of bidiSafe(name)) out += isXmlChar(c.codePointAt(0) ?? 0) ? c : "\ufffd";
  return out;
}

/** Every text node under the element, in order. */
function textOf(element: XmlElement): string {
  return element.children.map((c) => (c.kind === "text" ? c.text : textOf(c))).join("");
}

function find(element: XmlElement, name: string): XmlElement[] {
  const out = element.name === name ? [element] : [];
  for (const c of element.children) if (c.kind === "element") out.push(...find(c, name));
  return out;
}

const CRAFTED_NAMES = [
  "</text><script>alert(1)</script>",
  '"><image href="https://example.com/x.png"/>',
  "' onload='alert(1)",
  "&lt;script&gt;",
  "]]><!-- x -->",
  "{}</style><style>*{fill:url(https://example.com)}",
  "line\nbreak\ttab\rreturn",
  "control\u0000\u001b\ufffe chars",
  "lone \ud800 surrogate",
  "emoji \u{1f600} and \u202e override",
  "a stray isolate end \u2069 and an isolate start \u2067",
  "a paragraph\u2029separator and a next\u0085line",
];

describe("outside text stays text", () => {
  // Checks where the name lands as text, not the shape of the card's accessible name, which is the renderer's call.
  test.each(CRAFTED_NAMES)("a repo name %p passes the check and shows exactly as text", (name) => {
    const svg = expectPassed(renderStubLayout({ title: name, rows: [{ label: name, value: name }] }));
    const root = parseXml(svg);
    expect(find(root, "script")).toEqual([]);
    expect(find(root, "image")).toEqual([]);
    expect(find(root, "style")).toHaveLength(1);
    const shown = asShown(name);
    const texts = [...find(root, "title"), ...find(root, "text"), ...find(root, "tspan")];
    expect(texts).toHaveLength(4);
    for (const t of find(root, "tspan")) expect(textOf(t)).toBe(shown);
    for (const t of [...find(root, "title"), ...find(root, "text")]) expect(textOf(t)).toStartWith(shown);
    const label = root.attributes.find((a) => a.name === "aria-label");
    expect(label?.value).toContain(shown);
  });

  test("the stub layout's own card passes, with its animation, gradient and reduced-motion rule", () => {
    const result = renderStubCard({ title: "Tallied", rows: [{ label: "TypeScript", value: "62%" }] });
    expect(rules(result)).toEqual([]);
  });

  test("the card that ships is the checked tree written out, and writing it again changes nothing", () => {
    const first = expectPassed(renderStubLayout({ title: "a & b", rows: [] }));
    expect(expectPassed(first)).toBe(first);
  });
});

describe("a crafted template (user CSS) can't get out of its style sheet", () => {
  test.each<[string, string, CardRule]>([
    ["closes the style element and opens a script", "</style><script>alert(1)</script><style>", "css-syntax"],
    ["closes the style element with an entity", "&lt;/style&gt;", "css-syntax"],
    ["opens a CDATA section", "<![CDATA[ x ]]>", "css-syntax"],
    ["opens an HTML comment", "<!-- rect { fill: red } -->", "css-comment"],
    [
      "declares a font the build didn't embed",
      '@font-face { font-family: x; src: url("data:font/woff2;base64,AAAA") }',
      "font-source",
    ],
    ["reuses the font the build embedded", `@font-face { font-family: x; src: url("${FONT}") }`, "font-source"],
    ["starts an animation on hover", ".row:hover { animation: k 1s }", "css-selector"],
    ["loads an outside image", ".row { fill: url(https://example.com/a.png) }", "css-url"],
    ["points at an id the card doesn't have", ".row { fill: url(#nope) }", "reference"],
  ])("refused when it %s", (_, css, rule) => {
    const result = renderStubCard({ title: "t", rows: [], css }, OPTIONS);
    expect(result.ok).toBe(false);
    expect(rules(result)).toContain(rule);
  });

  test("user CSS checked on its own reports line 1, whatever line the problem is on", () => {
    expect(checkUserCss("\n\nrect:hover { fill: red }")).toEqual([{ rule: "css-selector", line: 1 }]);
  });

  test.each([
    ["direction as a property", ".row { direction: rtl }"],
    ["unicode-bidi as a property", ".row { unicode-bidi: isolate }"],
  ])("refused when it sets %s, so it can't undo the build's bidi paragraphs and isolation", (_, css) => {
    expect(checkUserCss(css)).toEqual([{ rule: "css-property", line: 1 }]);
  });

  test("a plain user rule passes", () => {
    expect(rules(renderStubCard({ title: "t", rows: [], css: ".row { fill: #0969da }" }, OPTIONS))).toEqual([]);
  });
});

/** Cases the check must refuse: [what, card, rule]. */
const REFUSED: [string, string, CardRule][] = [
  // Animations that target what they may not
  ["an animation of href", card('<set href="#t" attributeName="href" to="https://example.com"/>'), "animation-target"],
  ["an animation of style", card('<set href="#t" attributeName="style" to="fill:red"/>'), "animation-target"],
  ["an animation of an event handler", card('<set href="#t" attributeName="onclick" to="x"/>'), "animation-target"],
  ["an animation of xlink:href", card('<set attributeName="xlink:href" to="#t"/>', ` ${XLINK}`), "animation-target"],
  ["an animation with no target", card('<animate to="1"/>'), "animation-target"],
  ["animate on transform", card('<animate attributeName="transform" to="1"/>'), "animation-target"],
  // Animations started by the viewer
  ["a begin on click", card('<animate attributeName="opacity" to="0" begin="click"/>'), "animation-timing"],
  [
    "a begin on an element's event",
    card('<animate attributeName="opacity" to="0" begin="t.mouseover"/>'),
    "animation-timing",
  ],
  ["an end on an access key", card('<animate attributeName="opacity" to="0" end="accessKey(a)"/>'), "animation-timing"],
  [
    "a begin list with one event",
    card('<animate attributeName="opacity" to="0" begin="0s;t.focus+1s"/>'),
    "animation-timing",
  ],
  ["an animation started from :hover", card("<style>rect:hover { animation: spin 1s }</style>"), "css-selector"],
  ["a style on :focus", card("<style>rect:focus { fill: red }</style>"), "css-selector"],
  ["a style on :target", card("<style>#t:target { fill: red }</style>"), "css-selector"],
  ["a pseudo-element", card("<style>rect::before { fill: red }</style>"), "css-selector"],
  ["an attribute selector", card("<style>[href] { fill: red }</style>"), "css-selector"],
  ["a transition", card("<style>rect { transition: fill 1s }</style>"), "css-property"],
  // Functions and at-rules that load things
  [
    "image-set() with a plain string",
    card('<style>rect { fill: image-set("https://example.com/a.png" 1x) }</style>'),
    "css-function",
  ],
  ["@import", card('<style>@import "https://example.com/a.css";</style>'), "css-at-rule"],
  ["src() with a plain string", card('<style>rect { fill: src("https://example.com/a.png") }</style>'), "css-function"],
  [
    "image() with a plain string",
    card('<style>rect { fill: image("https://example.com/a.png") }</style>'),
    "css-function",
  ],
  ["cross-fade()", card('<style>rect { fill: cross-fade("a.png", "b.png") }</style>'), "css-function"],
  ["url( spelled with a CSS escape", card("<style>rect { fill: u\\72l(https://example.com/a) }</style>"), "css-url"],
  [
    "url( spelled with a hex escape and space",
    card("<style>rect { fill: \\75 rl(https://example.com/a) }</style>"),
    "css-url",
  ],
  ["URL spelled in capitals", card("<style>rect { fill: URL(https://example.com/a) }</style>"), "css-url"],
  ["a quoted url()", card('<style>rect { fill: url("https://example.com/a") }</style>'), "css-url"],
  ["an escaped property name", card("<style>rect { \\66 ill: url(https://example.com/a) }</style>"), "css-url"],
  // External URLs in animation values and keyframes
  [
    "an external url in values",
    card('<animate attributeName="fill" values="red;url(https://example.com/a)"/>'),
    "css-url",
  ],
  ["an external url in to", card('<set attributeName="fill" to="url(https://example.com/a#p)"/>'), "css-url"],
  [
    "an external url in from",
    card('<animate attributeName="stroke" from="url(//example.com/a)" to="red"/>'),
    "css-url",
  ],
  [
    "an external url in @keyframes",
    card("<style>@keyframes k { to { fill: url(https://example.com/a) } }</style>"),
    "css-url",
  ],
  // Fonts
  [
    "an @font-face source that's a web URL",
    card("<style>@font-face { font-family: x; src: url(https://example.com/f.woff2) }</style>"),
    "font-source",
  ],
  [
    "an @font-face source that's an image data URL",
    card('<style>@font-face { font-family: x; src: url("data:image/svg+xml;base64,PHN2Zz4=") }</style>'),
    "font-source",
  ],
  [
    "a user-supplied @font-face (a font data URL the build didn't embed)",
    card('<style>@font-face { font-family: x; src: url("data:font/woff2;base64,AAAA") }</style>'),
    "font-source",
  ],
  ["local() in @font-face", card("<style>@font-face { font-family: x; src: local(Arial) }</style>"), "css-function"],
  // Markup declarations
  [
    "an xml-stylesheet processing instruction",
    `<?xml-stylesheet href="https://example.com/a.css"?>${card("")}`,
    "xml-processing-instruction",
  ],
  ["an XML declaration", `<?xml version="1.0"?>${card("")}`, "xml-processing-instruction"],
  ["a processing instruction inside", card('<?xml-stylesheet href="a.css"?>'), "xml-processing-instruction"],
  ["a DOCTYPE declaring an entity", `<!DOCTYPE svg [<!ENTITY x "<script/>">]>${card("&x;")}`, "xml-doctype"],
  ["an entity that isn't predefined", card("<text>&nbsp;</text>"), "xml-entity"],
  ["a character reference to NUL", card("<text>&#0;</text>"), "xml-character"],
  ["a raw control character", card("<text>\u0001</text>"), "xml-character"],
  // Namespaces
  ["an allowed name in a foreign namespace", card('<x:rect xmlns:x="http://example.com/ns"/>'), "namespace"],
  ["the SVG namespace under a renamed prefix", `<s:svg xmlns:s="http://www.w3.org/2000/svg"/>`, "namespace"],
  ["a second prefix bound to SVG", card("", ' xmlns:s="http://www.w3.org/2000/svg"'), "namespace"],
  ["a root in the XHTML namespace", '<svg xmlns="http://www.w3.org/1999/xhtml"><rect/></svg>', "namespace"],
  ["a root with no namespace", "<svg><rect/></svg>", "namespace"],
  ["a default namespace redeclared inside", card('<g xmlns="http://www.w3.org/1999/xhtml"><script/></g>'), "namespace"],
  ["the xlink prefix bound elsewhere", card("", ' xmlns:xlink="http://example.com/ns"'), "namespace"],
  ["an xlink attribute with no declaration", card('<use xlink:href="#t"/>'), "namespace"],
  ["an xml: attribute", card('<text xml:space="preserve">a</text>'), "xml-attribute"],
  ["an xml:base attribute", card("", ' xml:base="https://example.com/"'), "xml-attribute"],
  // Comments and other ambiguous input
  ["a comment before the root", `<!-- x -->${card("")}`, "xml-comment"],
  ["a comment inside", card("<!-- x -->"), "xml-comment"],
  ["a comment after the root", `${card("")}<!-- x -->`, "xml-comment"],
  ["a CDATA section", card("<style><![CDATA[rect{fill:red}]]></style>"), "xml-cdata"],
  ["a comment in a style sheet", card("<style>rect { /* x */ fill: red }</style>"), "css-comment"],
  ["an HTML comment in a style sheet", card("<style>&lt;!-- rect { fill: red } --&gt;</style>"), "css-comment"],
  ["an unterminated string in CSS", card("<style>@font-face { font-family: 'x }</style>"), "css-syntax"],
  ["unbalanced braces", card("<style>rect { fill: red</style>"), "css-syntax"],
  // Outside or non-font data URLs in presentation attributes and inline styles
  ...["fill", "stroke", "filter", "mask", "clip-path"].flatMap((name): [string, string, CardRule][] => [
    [`an outside URL in ${name}`, card(`<path d="M0 0" ${name}="url(https://example.com/a#x)"/>`), "css-url"],
    [`a data URL in ${name}`, card(`<path d="M0 0" ${name}="url(data:image/svg+xml;base64,PHN2Zz4=)"/>`), "css-url"],
    [
      `an outside URL in a style attribute's ${name}`,
      card(`<path d="M0 0" style="${name}: url(https://example.com/a)"/>`),
      "css-url",
    ],
    [`a font data URL in ${name}`, card(`<path d="M0 0" ${name}="url(${FONT})"/>`), "css-url"],
  ]),
  // Elements that point at other documents or link out
  ["<use> pointing at another document", card('<use href="https://example.com/a.svg#x"/>'), "reference"],
  ["<use> pointing at a relative file", card('<use href="a.svg#x"/>'), "reference"],
  ["<use> with xlink:href to another document", card('<use xlink:href="a.svg#x"/>', ` ${XLINK}`), "reference"],
  ["<use> pointing at an id that doesn't exist", card('<use href="#nope"/>'), "reference"],
  ["<image>", card('<image href="https://example.com/a.png"/>'), "element"],
  ["<feImage>", card('<filter id="f"><feImage href="https://example.com/a.png"/></filter>'), "element"],
  ["<a>", card('<a href="https://example.com"><text>x</text></a>'), "element"],
  ["<script>", card("<script>alert(1)</script>"), "element"],
  ["<foreignObject>", card("<foreignObject><div/></foreignObject>"), "element"],
  ["<animateMotion>", card('<animateMotion path="M0 0"/>'), "element"],
  ["an href on <rect>", card('<rect href="#t"/>'), "attribute"],
  // Custom properties, var() and attr()
  [
    "a custom property carrying a URL",
    card("<style>rect { --x: url(https://example.com/a); fill: var(--x) }</style>"),
    "css-property",
  ],
  ["var() carrying a value into fill", card("<style>rect { fill: var(--x) }</style>"), "css-function"],
  [
    "var() with a URL fallback",
    card("<style>rect { fill: var(--x, url(https://example.com/a)) }</style>"),
    "css-function",
  ],
  ["attr() carrying a URL", card("<style>rect { fill: attr(data-x url) }</style>"), "css-function"],
  ["env()", card("<style>rect { fill: env(x) }</style>"), "css-function"],
  ["a custom property in a style attribute", card('<rect style="--x: hover"/>'), "css-property"],
  ["var() in a presentation attribute", card('<rect fill="var(--x)"/>'), "css-function"],
  // Event handlers and other attributes
  ["onload on the root", card("", ' onload="alert(1)"'), "attribute"],
  ["onclick on a shape", card('<rect onclick="alert(1)"/>'), "attribute"],
  ["onbegin on an animation", card('<animate attributeName="opacity" to="0" onbegin="alert(1)"/>'), "attribute"],
  ["an unknown attribute", card('<rect data-x="1"/>'), "attribute"],
  ["a style element with a media attribute", card('<style media="print">rect { fill: red }</style>'), "attribute"],
  ["a number attribute holding a URL", card('<rect width="url(https://example.com)"/>'), "attribute-value"],
  ["a class holding markup", card('<rect class="a&quot;b"/>'), "attribute-value"],
  ["an id with a space", card('<rect id="a b"/>'), "attribute-value"],
  ["a duplicate id", card('<rect id="t"/>'), "duplicate-id"],
  ["!important", card("<style>rect { fill: red !important }</style>"), "css-value"],
  ["an unknown property", card("<style>rect { behavior: url(#t) }</style>"), "css-property"],
  ["@namespace", card('<style>@namespace x "http://example.com";</style>'), "css-at-rule"],
  ["@supports", card("<style>@supports (fill: red) { rect { fill: red } }</style>"), "css-at-rule"],
  ["@media on hover", card("<style>@media (hover: hover) { rect { fill: red } }</style>"), "css-at-rule"],
  ["@media print", card("<style>@media print { rect { fill: red } }</style>"), "css-at-rule"],
  [
    "a listed media feature with a value off its list",
    card("<style>@media (prefers-color-scheme: blue) { rect { fill: red } }</style>"),
    "css-at-rule",
  ],
  [
    "@font-face inside @media",
    card(`<style>@media (prefers-color-scheme: dark) { @font-face { src: url("${FONT}") } }</style>`),
    "css-at-rule",
  ],
  // Markers: no <marker> element exists for them to point at
  ["marker-start", card('<path d="M0 0" marker-start="url(#t)"/>'), "attribute"],
  ["marker-end in a style", card('<path d="M0 0" style="marker-end: url(#t)"/>'), "css-property"],
  // Elements that an HTML page inlining the card would read differently
  ["a style inside a title", card("<title><style>rect { fill: red }</style></title>"), "element"],
  ["an svg inside a desc", card("<desc><svg/></desc>"), "element"],
  ["a link inside a metadata", card('<metadata><a href="https://example.com">x</a></metadata>'), "element"],
  ["a shape inside a metadata", card("<metadata><rect/></metadata>"), "element"],
  ["a shape inside text", card("<text>a<rect/></text>"), "element"],
  ["an element inside a style", card("<style><g/></style>"), "element"],
  // Namespaces, by element prefix alone
  ["a prefixed element with no declaration", card("<x:rect/>"), "namespace"],
  ["an element with the xlink prefix", card("<xlink:rect/>", ` ${XLINK}`), "namespace"],
  // Animation hrefs
  [
    "an animation pointing at another document",
    card('<animate href="https://example.com/a.svg#x" attributeName="opacity" to="0"/>'),
    "reference",
  ],
  ["an animation pointing at a missing id", card('<set href="#nope" attributeName="opacity" to="0"/>'), "reference"],
  [
    "an animation timed from a missing id",
    card('<animate attributeName="opacity" to="0" begin="nope.end"/>'),
    "reference",
  ],
  // Animation values and keywords
  ["a bad dur", card('<animate attributeName="opacity" to="0" dur="soon"/>'), "animation-timing"],
  ["a bad repeatCount", card('<animate attributeName="opacity" to="0" repeatCount="many"/>'), "animation-timing"],
  ["bad keyTimes", card('<animate attributeName="opacity" values="0;1" keyTimes="a;b"/>'), "attribute-value"],
  ["an unknown calcMode", card('<animate attributeName="opacity" to="0" calcMode="x"/>'), "attribute-value"],
  ["an unknown animation attribute", card('<animate attributeName="opacity" to="0" foo="1"/>'), "attribute"],
  [
    "a URL in animateTransform values",
    card('<animateTransform attributeName="transform" type="rotate" values="url(#t)"/>'),
    "attribute-value",
  ],
  ["text animating d", card('<animate attributeName="d" to="hello"/>'), "attribute-value"],
  ["an empty entry inside values", card('<animate attributeName="opacity" values="0;;1"/>'), "attribute-value"],
  // Attribute forms
  ["a keyword attribute holding a URL", card('<linearGradient id="g" gradientUnits="url(#t)"/>'), "attribute-value"],
  ["a widget role", card("", ' role="button"'), "attribute-value"],
  ["a bad lang", card("", ' lang="en_US!"'), "attribute-value"],
  ["aria-labelledby a missing id", card("", ' aria-labelledby="nope"'), "reference"],
  ["aria-describedby a non-id", card("", ' aria-describedby="#t"'), "attribute-value"],
  ["aria-labelledby with one id missing", card("", ' aria-labelledby="t nope"'), "reference"],
  ["a number ending in a point", card('<rect width="1."/>'), "attribute-value"],
  ["a number with a bare exponent", card('<rect width="1e"/>'), "attribute-value"],
  ["a number with a unit off the list", card('<rect width="1in"/>'), "attribute-value"],
  ["a number split from its unit", card('<rect width="1 px"/>'), "attribute-value"],
  ["aria-hidden that isn't true or false", card('<rect aria-hidden="yes"/>'), "attribute-value"],
  ["a shape inside tspan", card("<text><tspan><rect/></tspan></text>"), "element"],
  [
    "an xlink attribute other than href on an animation",
    card('<set xlink:title="x" attributeName="opacity" to="0"/>', ` ${XLINK}`),
    "attribute",
  ],
  ["an href on an element that isn't listed for it", card('<g href="#t"/>'), "attribute"],
  // The reader accepts the root's xlink declaration after its first use, so this fails on the attribute, not the namespace.
  [
    "an xlink attribute before its declaration on the root",
    `<svg xlink:href="#t" ${SVG} ${XLINK}><rect id="t"/></svg>`,
    "attribute",
  ],
  // CSS checker paths
  ["an @font-face with a prelude", card(`<style>@font-face x { src: url("${FONT}") }</style>`), "css-at-rule"],
  [
    "a media query ending in and",
    card("<style>@media (prefers-color-scheme: dark) and { rect { fill: red } }</style>"),
    "css-at-rule",
  ],
  ["a bare number as a keyframe selector", card("<style>@keyframes k { 50 { opacity: 0 } }</style>"), "css-selector"],
  ["keyframe selectors with no comma", card("<style>@keyframes k { from to { opacity: 0 } }</style>"), "css-selector"],
  ["a unit not on the list", card("<style>rect { stroke-width: 1in }</style>"), "css-value"],
  ["url() with two arguments", card('<style>rect { fill: url("#t" "#t") }</style>'), "css-url"],
  ["format() with an ident", card(`<style>@font-face { src: url("${FONT}") format(woff2) }</style>`), "css-value"],
  // Bidi that would reverse what a name says: only isolation and a direction are allowed
  ["a bidi override as a property", card('<text style="unicode-bidi: bidi-override">x</text>'), "css-value"],
  ["an isolate override as an attribute", card('<text unicode-bidi="isolate-override">x</text>'), "css-value"],
  ["an embedding in a style sheet", card("<style>text { unicode-bidi: embed }</style>"), "css-value"],
  ["two directions", card('<text direction="rtl ltr">x</text>'), "css-value"],
  ["a direction that isn't one", card('<text direction="inherit">x</text>'), "css-value"],
  [
    "an animated unicode-bidi",
    card('<set href="#t" attributeName="unicode-bidi" to="bidi-override"/>'),
    "animation-target",
  ],
  // Text where it doesn't belong, and the wrong root
  ["text directly in a group", card("<g>hello</g>"), "text-outside-text"],
  ["a root that isn't svg", '<g xmlns="http://www.w3.org/2000/svg"/>', "element"],
];

describe("the card check refuses what a card may not hold", () => {
  test.each(REFUSED)("%s", (_, svg, rule) => {
    expectRefused(svg, rule);
  });

  test("an oversized card", () => {
    expectRefused(card(`<text>${"x".repeat(MAX_CARD_BYTES)}</text>`), "size");
  });

  test("a card that grows past the limit when written out", () => {
    // A ' inside a double-quoted attribute is one byte as given and six (&apos;) as written.
    const svg = card("", ` aria-label="${"'".repeat(Math.ceil(MAX_CARD_BYTES / 5))}"`);
    expect(new TextEncoder().encode(svg).length).toBeLessThan(MAX_CARD_BYTES);
    expectRefused(svg, "size");
  });

  test("too many elements, and exactly the limit", () => {
    expectRefused(card("<g/>".repeat(MAX_ELEMENTS)), "element-count");
    // card() adds the root and one rect.
    expectPassed(card("<g/>".repeat(MAX_ELEMENTS - 2)));
  });

  test("elements nested too deep, and exactly the limit", () => {
    // card()'s root is depth 1.
    const nested = (n: number) => `${"<g>".repeat(n)}${"</g>".repeat(n)}`;
    expectRefused(card(nested(MAX_DEPTH)), "nesting");
    expectPassed(card(nested(MAX_DEPTH - 1)));
  });

  test("CSS brackets nested too deep, and exactly the limit", () => {
    // The declaration block is depth 1, so MAX_DEPTH - 1 parentheses inside it reach the limit.
    const brackets = (n: number) => `${"(".repeat(n)}${")".repeat(n)}`;
    expectRefused(card(`<style>rect { fill: ${brackets(MAX_DEPTH)} }</style>`), "nesting");
    const atLimit = checkCard(card(`<style>rect { fill: ${brackets(MAX_DEPTH - 1)} }</style>`), OPTIONS);
    expect(rules(atLimit)).not.toContain("nesting");
  });

  test("an oversized embedded font, and one at the limit", () => {
    const prefix = "data:font/woff2;base64,";
    const font = (chars: number) => `${prefix}${"A".repeat(chars - prefix.length)}`;
    const atLimit = font(MAX_FONT_URL_CHARS);
    const over = font(MAX_FONT_URL_CHARS + 4);
    const face = (url: string) => card(`<style>@font-face { font-family: x; src: url("${url}") }</style>`);
    expectRefused(face(over), "font-source", { embeddedFonts: [over] });
    expectPassed(face(atLimit), { embeddedFonts: [atLimit] });
  });

  test("a violation names the rule and the line, never the text", () => {
    const result = checkCard(card('\n<rect onclick="private-repo-name"/>'));
    expect(result).toEqual({ ok: false, violations: [{ rule: "attribute", line: 2 }] });
  });
});

describe("what a card may hold passes", () => {
  test.each([
    ["a credit as text in a metadata", card("<metadata>Example logo, under CC BY 4.0 &amp; credited.</metadata>")],
    [
      "isolation and a direction, as attributes, a style and a style sheet",
      card(
        '<style>text { unicode-bidi: plaintext }</style><text direction="rtl" unicode-bidi="isolate">x<tspan style="direction: ltr; unicode-bidi: isolate">y</tspan><tspan unicode-bidi="plaintext">z</tspan></text>',
      ),
    ],
    [
      "a load-time SMIL animation",
      card('<animate href="#t" attributeName="opacity" from="0" to="1" dur="0.4s" fill="freeze"/>'),
    ],
    [
      "an animation started by another one",
      card(
        '<animate id="a" attributeName="opacity" to="0" dur="1s"/><animate attributeName="x" to="5" begin="a.end+0.5s"/>',
      ),
    ],
    [
      "a transform animation",
      card(
        '<animateTransform attributeName="transform" type="rotate" values="0 5 5;360 5 5" dur="2s" repeatCount="indefinite"/>',
      ),
    ],
    [
      "a fill animation through a gradient",
      card(
        '<linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><set attributeName="fill" to="url(#g)" begin="1s"/>',
      ),
    ],
    [
      "an embedded font",
      card(`<style>@font-face { font-family: "Tallied Sans"; src: url("${FONT}") format("woff2") }</style>`),
    ],
    ["an unquoted embedded font", card(`<style>@font-face { font-family: x; src: url(${FONT}) }</style>`)],
    [
      "keyframes with reduced motion",
      card(
        "<style>@keyframes k { from, 50% { opacity: 0 } to { opacity: 1 } } rect { animation: k 1s cubic-bezier(0.2, 0, 0, 1) both } @media (prefers-reduced-motion: reduce) and (prefers-color-scheme: dark) { rect { animation: none } }</style>",
      ),
    ],
    [
      "structural selectors",
      card("<style>svg > rect:first-child, g rect:nth-child(2n+1), .a.b, #t { fill: rgb(0 0 0 / 50%) }</style>"),
    ],
    [
      "a filter",
      card(
        '<filter id="f"><feGaussianBlur in="SourceGraphic" stdDeviation="2"/></filter><g filter="url(#f)" transform="translate(1, 2) rotate(45)"/>',
      ),
    ],
    ["xlink:href, declared", card('<use xlink:href="#t"/>', ` ${XLINK}`)],
    ["text with every escaped character", card("<text>&lt;&gt;&amp;&quot;&apos;&#x1F600;&#169;</text>")],
    [
      "accessible names and language",
      card(
        '<title id="n">Stats</title><desc id="d">Totals</desc>',
        ' role="img" aria-labelledby="n" aria-describedby="d" lang="en-US"',
      ),
    ],
    [
      // Signal light, with Signal dark under the dark media query: the card's surface and its border, a soft accent
      // glow, and a badge carrying shadow 2 ("raised") to exercise feDropShadow; a real card's badges sit flat. The
      // surface is flat, with a border and no shadow. More contrast darkens the border in light and lightens it in dark.
      "a card shaped like a real one, from the default theme's values",
      card(
        '<defs><radialGradient id="glow"><stop class="glow" offset="0"/><stop class="glow" offset="1" stop-opacity="0"/></radialGradient>' +
          '<filter id="raised"><feDropShadow class="raised" dx="0" dy="4" stdDeviation="6"/></filter></defs>' +
          "<style>@keyframes rise { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } } " +
          ".surface { fill: #ffffff; stroke: #dcdff0 } .glow { stop-color: #eef1ff } .badge { fill: #2f4fe0; filter: url(#raised) } " +
          ".raised { flood-color: #0c1030; flood-opacity: 0.12 } " +
          "@media (prefers-reduced-motion: no-preference) { .badge { animation: rise 200ms cubic-bezier(0.2, 0, 0, 1) both } } " +
          "@media (prefers-color-scheme: dark) { .surface { fill: #0b0e24; stroke: #262b5c } .glow { stop-color: #1a2058 } " +
          ".badge { fill: #8ea2ff } .raised { flood-color: #000000; flood-opacity: 0.5 } } " +
          "@media (prefers-contrast: more) and (prefers-color-scheme: light) { .surface { stroke: #0c1030 } } " +
          "@media (prefers-contrast: more) and (prefers-color-scheme: dark) { .surface { stroke: #eef0ff } } " +
          "@media (forced-colors: active) { .badge { filter: none } }</style>" +
          '<rect class="surface" width="10" height="10"/><circle cx="5" cy="5" r="4" fill="url(#glow)"/><circle class="badge" cx="5" cy="5" r="2"/>',
      ),
    ],
    ["numbers in every form CSS allows", card('<rect width="1e1" height=".5" x="-1.5px" y="+2e-1" rx="10%"/>')],
    ["aria-hidden true", card('<rect aria-hidden="true"/>')],
    [
      "an animateTransform pointing at an element",
      card('<animateTransform href="#t" attributeName="transform" type="rotate" to="45"/>'),
    ],
    [
      "text and tspan holding animations",
      card(
        '<text>a<set attributeName="opacity" to="0"/><tspan>b<animate attributeName="opacity" to="1"/></tspan></text>',
      ),
    ],
    ["aria-labelledby with two ids", card('<title id="n">Stats</title>', ' aria-labelledby="n t" aria-hidden="false"')],
  ])("%s", (_, svg) => {
    expectPassed(svg);
  });
});
