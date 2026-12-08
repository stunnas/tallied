/** @jsxImportSource @tallied/render-cards */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { drawnLines } from "../card-test-support.ts";
import { checkCard } from "../check/check-card.ts";
import type { RemoteSource } from "../fonts/remote.ts";
import { renderSvg } from "../jsx/render.ts";
import type { Fitted } from "../text/measure.ts";
import { baseline, Line } from "./components.tsx";
import { prepareFonts } from "./fonts.ts";
import { CARD_WIDTHS, CardRefusedError, type CardSpec, renderCard } from "./render.tsx";
import { TEXT_SAMPLES } from "./text-samples.ts";
import { CARD, COLOR_ROLES, colors, faceFamilies, PRESETS, STYLES, themeCss } from "./theme.ts";

const FONTS = new URL("../../fonts/", import.meta.url);
const LONG = "@example · a-very-long-repository-name-that-will-not-fit-in-a-narrow-card";
/** A name in five scripts the preset faces don't cover: Arabic, Hebrew, Chinese, Korean and an emoji. */
const SCRIPTS = "مرحبا שלום 漢字 한국어 😀";

/** Stands in for downloads with small fixtures of the remote fonts, cut to the characters in fixtures/text.txt. */
const fixtures: RemoteSource & { asked: string[] } = {
  asked: [],
  async get(font) {
    this.asked.push(font.family);
    return new Uint8Array(readFileSync(new URL(`../fonts/fixtures/${font.folder}.ttf`, import.meta.url)));
  },
};

/** What the sample layout saw: the safe area's width and every width it fitted. */
interface Seen {
  width: number;
  fitted: Fitted[];
}

/** A small card: a label that may be cut, a hero figure and a caption. */
function sample(look: CardSpec["look"], label = LONG, seen?: Seen, height = 92): CardSpec {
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
      if (seen !== undefined) {
        seen.width = ctx.width;
        seen.fitted.push(name, hero, caption);
      }
      return {
        height,
        tree: (
          <>
            <Line style="label" fitted={name} y={baseline("label")} />
            <Line style="hero-figure" fitted={hero} y={baseline("hero-figure", 26)} />
            <Line style="caption" fitted={caption} y={baseline("caption", 76)} color="text.muted" />
          </>
        ),
      };
    },
  };
}

const urlsOf = (svg: string) => [...svg.matchAll(/url\("(data:font\/ttf;base64,[^"]+)"\)/g)].map((m) => m[1] ?? "");

describe("the theme", () => {
  test("every preset sets every role as a color in both modes", () => {
    for (const preset of PRESETS) {
      for (const mode of ["light", "dark"] as const) {
        expect(Object.keys(colors(preset, mode)).sort()).toEqual([...COLOR_ROLES].sort());
      }
    }
  });

  test("a card that follows the reader restates its colors and border for dark", () => {
    const light = colors("signal", "light");
    const dark = colors("signal", "dark");
    const auto = themeCss("signal", "auto");
    expect(auto).toContain(`.fill-text-default{fill:${light["text.default"]}}`);
    expect(auto).toContain(`rect.card-border{stroke:${light[CARD.border]}}`);
    expect(auto).toContain(`@media (prefers-color-scheme: dark){.fill-surface-page{fill:${dark["surface.page"]}}`);
    expect(auto).toContain(`.fill-text-default{fill:${dark["text.default"]}}`);
    expect(auto).toContain(`rect.card-border{stroke:${dark[CARD.border]}}}`);
  });

  test("the border takes its contrast role under prefers-contrast: more, dark after light", () => {
    const light = colors("signal", "light");
    const dark = colors("signal", "dark");
    const auto = themeCss("signal", "auto");
    const lightMore = `@media (prefers-contrast: more){rect.card-border{stroke:${light[CARD.borderContrast]}}}`;
    const darkMore = `@media (prefers-color-scheme: dark) and (prefers-contrast: more){rect.card-border{stroke:${dark[CARD.borderContrast]}}}`;
    expect(auto).toContain(lightMore);
    expect(auto).toContain(darkMore);
    expect(auto.indexOf(darkMore)).toBeGreaterThan(auto.indexOf(lightMore));
    for (const mode of ["light", "dark"] as const) {
      const fixed = themeCss("signal", mode);
      expect(fixed).not.toContain("prefers-color-scheme");
      expect(fixed).toContain(
        `@media (prefers-contrast: more){rect.card-border{stroke:${colors("signal", mode)[CARD.borderContrast]}}}`,
      );
    }
  });

  test("the card's tokens and type styles come from the token file", () => {
    expect(CARD).toEqual({
      widths: { narrow: 410, wide: 830 },
      padding: 24,
      radius: 12,
      radii: { instrument: 8, ledger: 4 },
      borderWidth: 1,
      ruleHeavy: 2,
      border: "border.subtle",
      borderContrast: "text.default",
    });
    expect(CARD_WIDTHS).toEqual(["narrow", "wide"]);
    expect(STYLES["figure-large"]).toEqual({ role: "mono", size: 24, lineHeight: 32, weight: 500, letterSpacing: 0 });
    expect(STYLES["label-mono"]).toEqual({ role: "mono", size: 11, lineHeight: 16, weight: 400, letterSpacing: 0.88 });
    expect(STYLES["hero-figure"]).toEqual({
      role: "display",
      size: 48,
      lineHeight: 48,
      weight: 700,
      letterSpacing: -0.96,
    });
    expect(STYLES.figure).toEqual({ role: "mono", size: 14, lineHeight: 20, weight: 500, letterSpacing: 0 });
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

  test("declares each face at the weight the style asks for, even when the family has only a lighter one", async () => {
    // Matrix's display face is VT323, which has only weight 400; the hero figure asks for 700.
    const fonts = await prepareFonts("matrix", [{ style: "hero-figure", text: "1,284" }], FONTS);
    fonts.fit("hero-figure", "1,284", 1000);
    const { css } = await fonts.embed();
    expect(css).toMatch(
      /@font-face\{font-family:"f1";src:url\("data:font\/ttf;base64,[^"]+"\) format\("truetype"\);font-weight:700\}/,
    );
  });

  test("measures with the style's letter spacing", async () => {
    // Heading has -0.64px of letter spacing; "Tallied" has seven graphemes.
    const spacedFonts = await prepareFonts("signal", [{ style: "heading", text: "Tallied" }], FONTS);
    const spaced = spacedFonts.fit("heading", "Tallied", 1000).width;
    spacedFonts.dispose();
    const { fit: fitText } = await import("../text/measure.ts");
    const { loadShaper } = await import("../text/shape.ts");
    const { subsetFace } = await import("../fonts/faces.ts");
    const face = await subsetFace(
      { family: faceFamilies("signal").display, weight: STYLES.heading.weight, opticalSize: STYLES.heading.size },
      "Tallied…",
      FONTS,
    );
    const shaper = await loadShaper(face.bytes);
    const unspaced = fitText("Tallied", [shaper], 32, 1000).width;
    shaper.dispose();
    expect(spaced).toBeCloseTo(unspaced + STYLES.heading.letterSpacing * 7, 6);
  });

  test("refuses text it wasn't given, without naming the text, and fitting after embedding", async () => {
    const fonts = await prepareFonts("signal", [{ style: "body", text: "ok" }], FONTS);
    expect(() => fonts.fit("body", "secret-repo", 100)).toThrow("a body text wasn't given to prepareFonts");
    let message = "";
    try {
      fonts.fit("body", "secret-repo", 100);
    } catch (error) {
      message = String(error);
    }
    expect(message).not.toContain("secret-repo");
    expect(() => fonts.fit("caption", "ok", 100)).toThrow("a caption text wasn't given");
    fonts.fit("body", "ok", 100);
    await fonts.embed();
    expect(() => fonts.fit("body", "ok", 100)).toThrow("already embedded");
    await expect(fonts.embed()).rejects.toThrow("already embedded");
  });
});

describe("a card's fonts for other scripts", () => {
  test("adds the remote fonts that cover what the preset's faces don't, in order, and embeds what they draw", async () => {
    fixtures.asked = [];
    const fonts = await prepareFonts("signal", [{ style: "body", text: SCRIPTS }], FONTS, fixtures);
    expect(fixtures.asked).toEqual([
      "Noto Sans Arabic",
      "Noto Sans Hebrew",
      "Noto Sans SC",
      "Noto Sans KR",
      "Noto Emoji",
    ]);
    const fitted = fonts.fit("body", SCRIPTS, 10_000);
    expect(fitted.cut).toBe(false);
    const { css, urls } = await fonts.embed();
    // Geist for the spaces, then the five remote fonts.
    expect(urls.length).toBe(6);
    expect(css).toContain(`.t-body{font-family:"f1","f2","f3","f4","f5","f6",sans-serif;`);
  });

  test("downloads nothing for text the preset's faces cover", async () => {
    fixtures.asked = [];
    const fonts = await prepareFonts("signal", [{ style: "body", text: "plain" }], FONTS, fixtures);
    fonts.dispose();
    expect(fixtures.asked).toEqual([]);
  });

  test("only the style whose text needs a remote font gets it", async () => {
    fixtures.asked = [];
    const texts = [
      { style: "body" as const, text: "שלום ok" },
      { style: "label" as const, text: "plain" },
    ];
    const fonts = await prepareFonts("signal", texts, FONTS, fixtures);
    expect(fixtures.asked).toEqual(["Noto Sans Hebrew"]);
    for (const { style, text } of texts) fonts.fit(style, text, 10_000);
    const { css } = await fonts.embed();
    expect(css).toMatch(/\.t-body\{font-family:"f\d","f\d",sans-serif;/);
    expect(css).toMatch(/\.t-label\{font-family:"f\d",sans-serif;/);
  });

  test("an emoji made of several code points (a keycap, a heart with its variation selector, a flag) goes to one font", async () => {
    fixtures.asked = [];
    const text = "#️⃣❤️🇯🇵";
    const fonts = await prepareFonts("signal", [{ style: "body", text }], FONTS, fixtures);
    expect(fixtures.asked).toEqual(["Noto Emoji"]);
    fonts.fit("body", text, 10_000);
    const { css } = await fonts.embed();
    // Only the emoji face draws: the keycap's "#" goes with the rest of its grapheme, not to Geist.
    expect(css).toContain(`.t-body{font-family:"f1",sans-serif;`);
  });

  test("a remote font that can't be had fails the card, naming the font", async () => {
    const failing: RemoteSource = {
      get: async (font) => {
        throw new Error(`downloading ${font.family} failed`);
      },
    };
    await expect(
      renderCard(
        sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }, SCRIPTS),
        FONTS,
        failing,
      ),
    ).rejects.toThrow("downloading Noto Sans Arabic failed");
  });

  test("without a remote source, those characters fall to the reader's fonts, and nothing more is embedded", async () => {
    const fonts = await prepareFonts("signal", [{ style: "body", text: SCRIPTS }], FONTS);
    fonts.fit("body", SCRIPTS, 10_000);
    const { urls, readerFonts } = await fonts.embed();
    expect(urls.length).toBe(1);
    expect(readerFonts).toBe(true);
  });

  test("says when text falls to the reader's fonts, and not when every character has a face", async () => {
    const plain = { layout: "signal", preset: "signal", mode: "auto", width: "narrow" } as const;
    expect((await renderCard(sample(plain, "plain text, 12 · 34 × 5 — ok"), FONTS)).readerFonts).toBe(false);
    expect((await renderCard(sample(plain, SCRIPTS), FONTS)).readerFonts).toBe(true);
    expect((await renderCard(sample(plain, SCRIPTS), FONTS, fixtures)).readerFonts).toBe(false);
    // A space no face has, such as an ideographic space between Latin words, draws nothing, so it doesn't count.
    expect((await renderCard(sample(plain, "plain\u3000text"), FONTS)).readerFonts).toBe(false);
  });

  test("a card with them passes the card check", async () => {
    const card = await renderCard(
      sample({ layout: "signal", preset: "ledger", mode: "auto", width: "narrow" }, SCRIPTS),
      FONTS,
      fixtures,
    );
    expect(card.svg).toContain(`>${SCRIPTS}</text>`);
  });
});

describe("right-to-left and mixed text", () => {
  test("bidi controls in a name are removed from what's drawn, the <desc> and the alt text", async () => {
    const name = "\u202eevil\u2069 name\u2066";
    const card = await renderCard(
      sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }, name),
      FONTS,
    );
    expect(card.svg).not.toMatch(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u);
    expect(card.svg).toContain(">evil name</text>");
    expect(card.svg).toContain('<desc id="card-desc">1,284 commits this year by evil name</desc>');
    expect(card.alt).toBe("1,284 commits this year by evil name");
  });

  test('a name in a line of several parts is its own isolated paragraph, its "…" inside', () => {
    const part = (text: string) => ({ text, cut: text.endsWith("…"), width: 10 });
    const line = renderSvg(
      <Line
        style="body"
        y={10}
        fitted={[
          { fitted: part("by ") },
          { fitted: part("مرحبا 123…"), isolate: true },
          { fitted: part(": 45 stars") },
        ]}
      />,
    );
    expect(line).toContain(`>by <tspan unicode-bidi="plaintext">مرحبا 123…</tspan>: 45 stars</text>`);
    expect(renderSvg(<Line style="body" y={10} fitted={[{ fitted: part("") }]} />)).toBe("");
    // A name fitted to nothing drops out, isolation and all.
    const empty = renderSvg(
      <Line
        style="body"
        y={10}
        fitted={[{ fitted: part("by ") }, { fitted: part(""), isolate: true }, { fitted: part(": 45") }]}
      />,
    );
    expect(empty).toContain(">by : 45</text>");
    expect(empty).not.toContain("<tspan");
  });

  test("a part can take its own color role, isolated or not; an empty one drops out", () => {
    const part = (text: string) => ({ text, cut: false, width: 10 });
    const colored = renderSvg(
      <Line
        style="label-mono"
        y={10}
        color="text.muted"
        fitted={[
          { fitted: part("Levels 5 · ") },
          { fitted: part("10"), color: "text.default" },
          { fitted: part(" · 25") },
        ]}
      />,
    );
    expect(colored).toContain('class="t-label-mono fill-text-muted"');
    expect(colored).toContain('>Levels 5 · <tspan class="fill-text-default">10</tspan> · 25</text>');
    const both = renderSvg(
      <Line style="body" y={10} fitted={[{ fitted: part("مرحبا"), isolate: true, color: "accent" }]} />,
    );
    expect(both).toContain('<tspan unicode-bidi="plaintext" class="fill-accent">مرحبا</tspan>');
    const empty = renderSvg(
      <Line style="body" y={10} fitted={[{ fitted: part("by ") }, { fitted: part(""), color: "accent" }]} />,
    );
    expect(empty).not.toContain("<tspan");
  });

  test('each line is its own bidi paragraph, so a right-to-left name reads in order and its "…" goes on its left', () => {
    const line = renderSvg(<Line style="body" fitted={{ text: "مرحبا…", cut: true, width: 40 }} y={10} />);
    expect(line).toContain(` unicode-bidi="plaintext">مرحبا…</text>`);
  });
});

describe("Card text fits", () => {
  test("the test fonts hold every character of the samples", () => {
    const held = new Set(readFileSync(new URL("../fonts/fixtures/text.txt", import.meta.url), "utf8"));
    for (const text of Object.values(TEXT_SAMPLES)) for (const c of text) expect([c, held.has(c)]).toEqual([c, true]);
  });

  // Every sample, in a small and a large style, on one card per preset and width, and each also as an isolated name
  // between fixed text ("by …: 45 stars"), fitted to the width the fixed parts leave. Measured again from the faces the
  // card embeds, each line fits the safe area with no character left to the reader's fonts, and the card passes the
  // card check, which renderCard runs.
  const lines = Object.entries(TEXT_SAMPLES).flatMap(([name, text]) => [
    { name, style: "body" as const, text },
    { name, style: "heading" as const, text },
  ]);
  const BEFORE = "by ";
  const AFTER = ": 45 stars";
  const cases = PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [preset, width] as const));

  test.each(cases)("%s, %s", async (preset, width) => {
    const fitted: { name: string; style: string; fitted: Fitted; width: number }[] = [];
    const card = await renderCard(
      {
        look: { layout: "signal", preset, mode: "auto", width },
        title: "Text samples",
        description: Object.values(TEXT_SAMPLES).join(" / "),
        texts: [
          ...lines.map(({ style, text }) => ({ style, text })),
          { style: "body" as const, text: BEFORE },
          { style: "body" as const, text: AFTER },
        ],
        layout(ctx) {
          let top = 0;
          const tree = lines.map(({ name, style, text }) => {
            const line = ctx.fit(style, text);
            fitted.push({ name, style, fitted: line, width: ctx.width });
            const y = baseline(style, top);
            top += STYLES[style].lineHeight;
            return <Line style={style} fitted={line} y={y} />;
          });
          for (const [name, text] of Object.entries(TEXT_SAMPLES)) {
            const before = ctx.fit("body", BEFORE);
            const after = ctx.fit("body", AFTER);
            const fittedName = ctx.fit("body", text, ctx.width - before.width - after.width);
            const joined = before.text + fittedName.text + after.text;
            fitted.push({
              name: `${name} as a part`,
              style: "body",
              fitted: { text: joined, cut: fittedName.cut, width: before.width + fittedName.width + after.width },
              width: ctx.width,
            });
            const parts = [{ fitted: before }, { fitted: fittedName, isolate: true }, { fitted: after }];
            tree.push(<Line style="body" fitted={parts} y={baseline("body", top)} />);
            top += STYLES.body.lineHeight;
          }
          return { height: top, tree: <>{tree}</> };
        },
      },
      FONTS,
      fixtures,
    );
    expect(card.width).toBe(CARD.widths[width]);
    for (const line of fitted) {
      // Cut, never to nothing but its "…".
      expect(line.fitted.text.length).toBeGreaterThan(1);
    }
    // Measured again from the card as written, every line fits the safe area, drawn only in faces the card embeds.
    const drawn = await drawnLines(card.svg);
    expect(drawn.map((line) => line.text)).toEqual(fitted.map((line) => line.fitted.text));
    for (const line of drawn) {
      expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
      expect([line.text, line.fallback]).toEqual([line.text, false]);
    }
    // The long Latin name never fits whole, so it's cut, and the cut is what the card shows.
    const latin = fitted.find((line) => line.name === "latin" && line.style === "heading");
    expect(latin?.fitted.cut).toBe(true);
    expect(card.svg).toContain(`>${latin?.fitted.text}</text>`);
  });
});

describe("rendering a card", () => {
  for (const preset of PRESETS) {
    test(`${preset}: passes the card check in every mode at both widths`, async () => {
      for (const mode of ["auto", "light", "dark"] as const) {
        for (const width of CARD_WIDTHS) {
          const card = await renderCard(sample({ layout: "signal", preset, mode, width }), FONTS);
          expect(card.width).toBe(CARD.widths[width]);
          expect(card.height).toBe(92 + CARD.padding * 2);
          expect(card.svg).toStartWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.widths[width]}"`);
        }
      }
    }, 60_000);
  }

  test("fits text to the safe area, not the card's width", async () => {
    for (const width of CARD_WIDTHS) {
      const seen: Seen = { width: 0, fitted: [] };
      await renderCard(sample({ layout: "signal", preset: "signal", mode: "auto", width }, LONG, seen), FONTS);
      expect(seen.width).toBe(CARD.widths[width] - CARD.padding * 2);
      for (const fitted of seen.fitted) expect(fitted.width).toBeLessThanOrEqual(seen.width);
    }
    // A label wider than the narrow card's safe area but narrower than the card is still cut.
    const between = "@example · tallied-and-stats-and-a-few-more-repositories-xy";
    const measure = await prepareFonts("signal", [{ style: "label", text: between }], FONTS);
    const whole = measure.fit("label", between, 10_000).width;
    measure.dispose();
    expect(whole).toBeGreaterThan(CARD.widths.narrow - CARD.padding * 2);
    expect(whole).toBeLessThanOrEqual(CARD.widths.narrow);
    const seen: Seen = { width: 0, fitted: [] };
    await renderCard(
      sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }, between, seen),
      FONTS,
    );
    expect(seen.fitted[0]?.cut).toBe(true);
  });

  test("draws the frame from the card tokens", async () => {
    const card = await renderCard(sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }), FONTS);
    expect(card.svg).toContain(
      `<rect class="card-border fill-surface-card stroke-border-subtle" x="0.5" y="0.5" width="409" height="139" rx="12" stroke-width="1"/>`,
    );
    expect(card.svg).toContain(`<clipPath id="inside"><rect x="1" y="1" width="408" height="138" rx="11"/></clipPath>`);
    expect(card.svg).toContain(`<g clip-path="url(#inside)"><g transform="translate(24 24)">`);
    expect(card.svg).toContain(`class="t-caption fill-text-muted"`);
  });

  test("refuses a width that isn't one of the card's", async () => {
    const look = { layout: "signal", preset: "signal", mode: "auto", width: "medium" } as unknown as CardSpec["look"];
    await expect(renderCard(sample(look), FONTS)).rejects.toThrow(`"medium" isn't a card width`);
  });

  test("refuses a layout that isn't one of the three, rather than drawing a default frame", async () => {
    for (const layout of ["grid", "constructor"]) {
      const look = { layout, preset: "signal", mode: "auto", width: "narrow" } as unknown as CardSpec["look"];
      await expect(renderCard(sample(look), FONTS)).rejects.toThrow(`"${layout}" isn't a card layout`);
    }
  });

  test("rounds a fractional layout height up", async () => {
    const card = await renderCard(
      sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }, LONG, undefined, 92.4),
      FONTS,
    );
    expect(card.height).toBe(Math.ceil(92.4 + CARD.padding * 2));
  });

  test("a line with no text draws nothing", () => {
    expect(renderSvg(<Line style="body" fitted={{ text: "", cut: true, width: 0 }} y={10} />)).toBe("");
  });

  test("is labelled by its title and description, and returns the description, unescaped, as alt text", async () => {
    const card = await renderCard(
      sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }, "<b>@me</b>"),
      FONTS,
    );
    expect(card.svg).toContain(`role="img" aria-labelledby="card-title card-desc"`);
    expect(card.svg).toContain(`<title id="card-title">Profile card</title>`);
    expect(card.svg).toContain(`<desc id="card-desc">1,284 commits this year by &lt;b&gt;@me&lt;/b&gt;</desc>`);
    expect(card.alt).toBe("1,284 commits this year by <b>@me</b>");
  });

  test("cuts text that doesn't fit the safe area and keeps the whole of it in the description", async () => {
    const narrow = await renderCard(
      sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }),
      FONTS,
    );
    const wide = await renderCard(sample({ layout: "signal", preset: "signal", mode: "auto", width: "wide" }), FONTS);
    expect(narrow.svg).toContain("…</text>");
    expect(narrow.svg).toContain(LONG);
    expect(wide.svg).toContain(`>${LONG}</text>`);
  });

  test("renders the same card from the same spec", async () => {
    const look = { layout: "signal", preset: "ledger", mode: "auto", width: "wide" } as const;
    expect((await renderCard(sample(look), FONTS)).svg).toBe((await renderCard(sample(look), FONTS)).svg);
  });

  test("returns only what the card check passed, and throws when it refuses", async () => {
    const card = await renderCard(sample({ layout: "signal", preset: "ledger", mode: "dark", width: "wide" }), FONTS);
    expect(checkCard(card.svg, { embeddedFonts: urlsOf(card.svg) })).toEqual({ ok: true, svg: card.svg });
    const bad: CardSpec = {
      ...sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }),
      layout: () => ({ height: 10, tree: <rect style="fill:url(https://example.com/x.png)" /> }),
    };
    await expect(renderCard(bad, FONTS)).rejects.toThrow(CardRefusedError);
  });

  test("a layout that throws passes its error on", async () => {
    const bad: CardSpec = {
      ...sample({ layout: "signal", preset: "signal", mode: "auto", width: "narrow" }),
      layout: () => {
        throw new Error("layout failed");
      },
    };
    await expect(renderCard(bad, FONTS)).rejects.toThrow("layout failed");
  });
});
