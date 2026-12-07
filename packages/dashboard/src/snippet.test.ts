import { describe, expect, test } from "bun:test";
import { escapeAttribute } from "@tallied/render-cards";
import { cardAlts, loadAlts } from "./snippet.ts";

const img = (card: string, alt: string) =>
  `<img src="https://octo-cat.github.io/stats/cards/${card}.svg" alt="${escapeAttribute(alt)}" dir="auto">`;

describe("cardAlts", () => {
  test("each card's alt text, by name, unescaped as the run escaped it", () => {
    // Literal entities in the alt text itself must come back as typed: unescaping &amp; first would turn them into
    // characters.
    const alt = `Languages, past year: "C & C++" 40%, <Rust> 30%, it's\tfine &amp; done, a &lt;b&gt; &quot;c&quot;`;
    const snippet = ["<!-- Tallied's cards -->", img("languages", alt), img("split", "Public and private")].join("\n");
    const alts = cardAlts(snippet);
    expect(alts.get("languages")).toBe(alt);
    expect(alts.get("split")).toBe("Public and private");
    expect([...alts.keys()]).toEqual(["languages", "split"]);
  });

  test("anything that isn't a card image is ignored", () => {
    expect(cardAlts("# Cards\n<img src='x.svg' alt='single quotes'>\n<p>no image</p>").size).toBe(0);
  });
});

describe("loadAlts", () => {
  const url = new URL("https://octo-cat.github.io/stats/cards/README.md");
  test("a missing snippet or no connection gives no alt texts, never an error", async () => {
    expect((await loadAlts(url, (async () => new Response("", { status: 404 })) as unknown as typeof fetch)).size).toBe(
      0,
    );
    const offline = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect((await loadAlts(url, offline)).size).toBe(0);
  });

  test("a snippet cut off partway gives no alt texts", async () => {
    const cut = (async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new TypeError("connection reset"));
          },
        }),
      )) as unknown as typeof fetch;
    expect((await loadAlts(url, cut)).size).toBe(0);
  });

  test("a served snippet is read", async () => {
    const served = (async () => new Response(img("rhythm", "Rhythm"))) as unknown as typeof fetch;
    expect((await loadAlts(url, served)).get("rhythm")).toBe("Rhythm");
  });
});
