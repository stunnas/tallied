// The readers' refusals: input the XML and CSS readers can't read the one way, each refused with its rule.

import { describe, test } from "bun:test";
import { card, expectRefused, SVG } from "../card-test-support.ts";
import type { CardRule } from "./violations.ts";

const MALFORMED: [string, string, CardRule][] = [
  // CSS reader paths
  ["a URL that doesn't end", card("<style>rect { fill: url(#t</style>"), "css-syntax"],
  ["a space inside an unquoted URL", card("<style>rect { fill: url(#a b) }</style>"), "css-syntax"],
  ["a quote inside an unquoted URL", card("<style>rect { fill: url(#a'b) }</style>"), "css-syntax"],
  ["a parenthesis inside an unquoted URL", card("<style>rect { fill: url(#a(b) }</style>"), "css-syntax"],
  ["a line break inside a string", card("<style>rect { font-family: 'a\nb' }</style>"), "css-syntax"],
  ["a backslash before a line break", card("<style>rect { fill: red\\\n }</style>"), "css-syntax"],
  ["a lone -->", card("<style>rect --&gt; { fill: red }</style>"), "css-comment"],
  ["mismatched brackets", card("<style>rect { fill: rgb(0 0 0] }</style>"), "css-syntax"],
  // XML reader paths
  ["empty input", "", "xml-syntax"],
  ["a mismatched closing tag", `<svg ${SVG}><g></rect></svg>`, "xml-syntax"],
  ["a duplicate attribute", card('<rect x="1" x="2"/>'), "xml-syntax"],
  ["no space between attributes", card('<rect x="1"y="2"/>'), "xml-syntax"],
  ["an unquoted attribute value", card("<rect x=1/>"), "xml-syntax"],
  ["< in an attribute value", card('<rect class="a<b"/>'), "xml-syntax"],
  ["]]> in text", card("<text>a]]>b</text>"), "xml-syntax"],
  ["text after the root", `${card("")}x`, "xml-syntax"],
  ["an unknown <! declaration", card("<!ELEMENT x ANY>"), "xml-syntax"],
  ["an unclosed root", `<svg ${SVG}><g/>`, "xml-syntax"],
  ["a raw carriage return", card("<text>a\rb</text>"), "xml-character"],
  ["& with no ;", card("<text>a & b</text>"), "xml-entity"],
  ["a hex reference with seven digits", card("<text>&#x0000041;</text>"), "xml-entity"],
  ["a reference that runs on", card("<text>&#00000000000000065;</text>"), "xml-entity"],
  ["a reference to a surrogate", card("<text>&#xD800;</text>"), "xml-character"],
  ["a reference beyond Unicode", card("<text>&#x110000;</text>"), "xml-character"],
  ["a lowercase doctype", `<!doctype svg>${card("")}`, "xml-doctype"],
];

describe("the readers refuse what they can't read the one way", () => {
  test.each(MALFORMED)("%s", (_, svg, rule) => {
    expectRefused(svg, rule);
  });
});
