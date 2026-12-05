// The leak test's cut-name case, on a real card: a private repo's name that a card cut to fit is still caught, in the
// visible text before "…", in <desc> and in the alt text. A card shouldn't hold such a name at all; this shows that the
// leak test catches one that got there anyway.

import { describe, expect, test } from "bun:test";
import { type LeakTerms, scanText } from "@tallied/core";
import { baseline, Line, renderCard } from "@tallied/render-cards";

const FONTS = new URL("../../render-cards/fonts/", import.meta.url);
const PRIVATE = "acme/secret-project-with-a-name-far-too-long-for-a-narrow-card";

const terms: LeakTerms = {
  privateRepoNames: [PRIVATE],
  privateRepoNodeIds: [],
  privateRepoDatabaseIds: [],
  unnamedOwners: [{ login: "acme" }],
  emails: [],
  publishedWords: [],
};

describe("a private name cut to fit a card", () => {
  // The visible text is caught as a cut name; <desc> and the alt text are never cut, so they hold the whole name.
  test("is caught in what the card shows, in its <desc> and in its alt text", async () => {
    let visible = "";
    const card = await renderCard(
      {
        look: { layout: "signal", preset: "signal", mode: "auto", width: "narrow" },
        title: "Profile card",
        description: `Most active in ${PRIVATE}`,
        texts: [{ style: "heading", text: PRIVATE }],
        layout(ctx) {
          const fitted = ctx.fit("heading", PRIVATE);
          visible = fitted.text;
          return { height: 40, tree: Line({ style: "heading", fitted, y: baseline("heading") }) };
        },
      },
      FONTS,
    );
    expect(visible.endsWith("…")).toBe(true);
    expect(visible.length).toBeLessThan(PRIVATE.length);

    const withoutDesc = card.svg.replace(/<desc[^>]*>[^<]*<\/desc>/, "");
    expect(withoutDesc).not.toContain(PRIVATE);
    const found = (path: string, text: string) => scanText([{ path, text }], terms).map((v) => v.rule);
    expect(found("card.svg", withoutDesc)).toContain("cut-name");
    expect(found("card.svg", card.svg)).toContain("private-repo-name");
    expect(found("alt.txt", card.alt)).toContain("private-repo-name");
  });
});
