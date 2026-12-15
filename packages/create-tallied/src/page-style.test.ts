import { describe, expect, test } from "bun:test";
import tokens from "../../../tokens/tallied.tokens.json";
import { startPage } from "./manifest-page.ts";
import { pageStyle } from "./page-style.ts";

const signal = tokens.theme.signal;

describe("pageStyle", () => {
  test("takes Signal's role colours for light and dark, the dark ones under the system's dark scheme", () => {
    const style = pageStyle();
    const [light, dark] = style.split("@media (prefers-color-scheme:dark)");
    for (const [part, mode] of [
      [light, signal.light],
      [dark, signal.dark],
    ] as const) {
      expect(part).toContain(`--page:${mode.color.surface.page.$value.hex}`);
      expect(part).toContain(`--text:${mode.color.text.default.$value.hex}`);
      expect(part).toContain(`--muted:${mode.color.text.muted.$value.hex}`);
      expect(part).toContain(`--accent:${mode.color.accent.$value.hex}`);
    }
  });

  test("its sizes come from the scales, in rem, and no colour is written outside the roles", () => {
    const style = pageStyle();
    expect(style).toContain(`padding:${tokens.space["7"].$value.value / 16}rem`);
    expect(style).toContain(`border-radius:${tokens.radius.lg.$value.value / 16}rem`);
    expect(style).toContain(`max-width:${tokens.card["width-narrow"].$value.value / 16}rem`);
    // Every hex colour is a role's value, set as a custom property.
    const rules = style.replace(/--[a-z-]+:#[0-9a-f]{6}/gi, "");
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test("the pages carry it", () => {
    expect(startPage({}, "s")).toContain(pageStyle());
  });
});
