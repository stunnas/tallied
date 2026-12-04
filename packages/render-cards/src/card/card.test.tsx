import { describe, expect, test } from "bun:test";
import { parse } from "opentype.js";
import tokens from "../../../../tokens/tallied.tokens.json";
import { checkCard } from "../check/check-card.ts";
import { prepareFonts } from "./fonts.ts";
import { baseline, CARD_WIDTHS, CardRefused, type CardSpec, Line, renderCard } from "./render.tsx";
import { CARD, COLOR_ROLES, colors, PRESETS, STYLES, themeCss } from "./theme.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const LONG = "@example · a-very-long-repository-name-that-will-not-fit-in-a-narrow-card";

/** A small card: a label that may be cut, a hero figure and a caption. */
function sample(look: CardSpec["look"], label = LONG): CardSpec {
  return {
    look,
    title: "Profile card",
    description: `1,284 commits this year by ${label}`,
    texts: [
      { style: "label", text: label },
      { style: "hero-figure", text: "1,284" },
      { style: "caption", text: "commits this year" },
    ],
    layout(ctx) {
      const name = ctx.fit("label", label);
      const hero = ctx.fit("hero-figure", "1,284");
      const caption = ctx.fit("caption", "commits this year");
      return {
        height: 92,
        tree: (
          <>
            <Line style="label" fitted={name} y={baseline("label")} />
            <Line style="hero-figure" fitted={hero} y={baseline("hero-figure", 26)} />
            <Line style="caption" fitted={caption} y={baseline("caption", 78)} color="text.muted" />
          </>
        ),
      };
    },
  };
}

describe("the theme", () => {
  test("every preset sets every role as a color in both modes", () => {
    for (const preset of PRESETS) {
      for (const mode of ["light", "dark"] as const) {
        expect(Object.keys(colors(preset, mode)).sort()).toEqual([...COLOR_ROLES].sort());
      }
    }
  });

  test("a card that follows the reader restates its colors for dark, and swaps the border for more contrast", () => {
    const auto = themeCss("signal", "auto");
    expect(auto).toContain(`.fill-text-default{fill:${colors("signal", "light")["text.default"]}}`);
    const dark0 = colors("signal", "dark");
    expect(auto).toContain(`@media (prefers-color-scheme: dark){.fill-surface-page{fill:${dark0["surface.page"]}}`);
    expect(auto).toContain(`.fill-text-default{fill:${dark0["text.default"]}}`);
    expect(auto).toContain(`.card-border{stroke:${colors("signal", "dark")[CARD.borderContrast]}}`);
    const dark = themeCss("signal", "dark");
    expect(dark).not.toContain("prefers-color-scheme");
    expect(dark).toContain(`.fill-text-default{fill:${colors("signal", "dark")["text.default"]}}`);
  });

  test("the card's tokens and type styles come from the token file", () => {
    expect(CARD).toEqual({ padding: 24, radius: 12, borderWidth: 1, borderContrast: "text.default" });
    expect(STYLES["hero-figure"]).toEqual({
      role: "display",
      size: 48,
      lineHeight: 48,
      weight: 700,
      letterSpacing: -0.96,
    });
    expect(STYLES.figure).toEqual({ role: "mono", size: 14, lineHeight: 20, weight: 500, letterSpacing: 0 });
    expect(tokens.card.$extensions["tallied.border-contrast"]).toBe("text.default");
  });
});

describe("a card's fonts", () => {
  test("embeds only the characters drawn, so a cut name's dropped tail isn't in the card", async () => {
    const fonts = await prepareFonts("signal", [{ style: "caption", text: "ab zq" }], FONTS);
    const fitted = fonts.fit("caption", "ab zq", 20);
    expect(fitted.cut).toBe(true);
    const { css, urls } = await fonts.embed();
    expect(urls.length).toBe(1);
    const bytes = Buffer.from(urls[0]?.split(",")[1] ?? "", "base64");
    const face = parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(face.charToGlyphIndex("q")).toBe(0);
    expect(face.charToGlyphIndex("…")).toBeGreaterThan(0);
    expect(css).toContain(`.t-caption{font-family:"f1",sans-serif;font-size:12px;font-weight:400}`);
  });

  test("a character the style's face lacks is drawn, and embedded, by the next face", async () => {
    // Synthwave's display face, Orbitron, has no "·"; its text face, Geist, does.
    const fonts = await prepareFonts("synthwave", [{ style: "heading", text: "a·b" }], FONTS);
    fonts.fit("heading", "a·b", 1000);
    const { css, urls } = await fonts.embed();
    expect(urls.length).toBe(2);
    expect(css).toContain(
      `.t-heading{font-family:"f1","f2",sans-serif;font-size:32px;font-weight:700;letter-spacing:-0.64px}`,
    );
  });

  test("refuses text it wasn't given, and fitting after embedding", async () => {
    const fonts = await prepareFonts("signal", [{ style: "body", text: "ok" }], FONTS);
    expect(() => fonts.fit("body", "other", 100)).toThrow("wasn't given to prepareFonts");
    expect(() => fonts.fit("caption", "ok", 100)).toThrow("wasn't given to prepareFonts");
    fonts.fit("body", "ok", 100);
    await fonts.embed();
    expect(() => fonts.fit("body", "ok", 100)).toThrow("already embedded");
    await expect(fonts.embed()).rejects.toThrow("already embedded");
  });
});

describe("rendering a card", () => {
  for (const preset of PRESETS) {
    test(`${preset}: passes the card check in every mode at both widths`, async () => {
      for (const mode of ["auto", "light", "dark"] as const) {
        for (const width of CARD_WIDTHS) {
          const card = await renderCard(sample({ preset, mode, width }), FONTS);
          expect(card.width).toBe(width);
          expect(card.height).toBe(92 + CARD.padding * 2);
          expect(card.svg).toStartWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}"`);
        }
      }
    }, 60_000);
  }

  test("is labelled by its title and description, and returns the description as alt text", async () => {
    const card = await renderCard(sample({ preset: "signal", mode: "auto", width: 410 }, "<b>@me</b>"), FONTS);
    expect(card.svg).toContain(`role="img" aria-labelledby="card-title card-desc"`);
    expect(card.svg).toContain(`<title id="card-title">Profile card</title>`);
    expect(card.svg).toContain(`<desc id="card-desc">1,284 commits this year by &lt;b&gt;@me&lt;/b&gt;</desc>`);
    expect(card.alt).toBe("1,284 commits this year by <b>@me</b>");
  });

  test("cuts text that doesn't fit the safe area and keeps the whole of it in the description", async () => {
    const narrow = await renderCard(sample({ preset: "signal", mode: "auto", width: 410 }), FONTS);
    const wide = await renderCard(sample({ preset: "signal", mode: "auto", width: 830 }), FONTS);
    expect(narrow.svg).toContain("…</text>");
    expect(narrow.svg).toContain(LONG);
    expect(wide.svg).toContain(`>${LONG}</text>`);
  });

  test("returns only what the card check passed, and throws when it refuses", async () => {
    const card = await renderCard(sample({ preset: "ledger", mode: "dark", width: 830 }), FONTS);
    const urls = [...card.svg.matchAll(/url\("(data:font\/ttf;base64,[^"]+)"\)/g)].map((m) => m[1] ?? "");
    expect(checkCard(card.svg, { embeddedFonts: urls })).toEqual({ ok: true, svg: card.svg });
    const bad: CardSpec = {
      ...sample({ preset: "signal", mode: "auto", width: 410 }),
      layout: () => ({ height: 10, tree: <rect style="fill:url(https://example.com/x.png)" /> }),
    };
    await expect(renderCard(bad, FONTS)).rejects.toThrow(CardRefused);
  });

  test("a layout that throws frees the fonts and passes its error on", async () => {
    const bad: CardSpec = {
      ...sample({ preset: "signal", mode: "auto", width: 410 }),
      layout: () => {
        throw new Error("layout failed");
      },
    };
    await expect(renderCard(bad, FONTS)).rejects.toThrow("layout failed");
  });
});
