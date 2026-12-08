import { expect, test } from "bun:test";
import { cardImageTag } from "./snippet.ts";

test("an <img> with both attributes escaped, and its direction left to the text", () => {
  expect(cardImageTag('https://octo.github.io/a&b/"x"/profile.svg', 'Say "hi" & <wave>')).toBe(
    '<img src="https://octo.github.io/a&amp;b/&quot;x&quot;/profile.svg" alt="Say &quot;hi&quot; &amp; &lt;wave&gt;" dir="auto">',
  );
});
