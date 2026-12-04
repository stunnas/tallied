// The profile card end to end: core works out its figures from a data file and render-cards draws them, so the two
// must agree on the figures' shape and on the trophies.

import { describe, expect, test } from "bun:test";
import { type DataFile, profileFigures, SCHEMA_VERSION, TROPHY_IDS } from "@tallied/core";
import { profileCard, renderCard, TROPHY_ICONS } from "@tallied/render-cards";

const FONTS = new URL("../../render-cards/fonts/", import.meta.url);

describe("the profile card from a data file", () => {
  test("render-cards has an icon for every trophy core can earn, and none for another", () => {
    expect(Object.keys(TROPHY_ICONS).sort()).toEqual([...TROPHY_IDS].sort());
  });

  test("core's figures draw as a card that passes the card check", async () => {
    const file: DataFile = {
      schemaVersion: SCHEMA_VERSION,
      generatedAt: "2026-12-04T12:00:00Z",
      timezone: "UTC",
      timezoneSet: false,
      settings: {
        sources: [],
        groups: [],
        anonymousRows: [],
        namedRepos: [],
        namedOwners: [],
        showCount: false,
        firstReviewTimes: false,
      },
      repos: [{ key: "r1", kind: "public", name: "octo/one" }],
      days: [],
      repoDays: [],
    };
    const figures = profileFigures(file, { languages: { top: 5, minShare: 0.01 }, cards: { trophies: [] } }, "octo");
    const card = await renderCard(profileCard(figures, { preset: "signal", mode: "auto", width: "narrow" }), FONTS);
    expect(card.alt).toBe(
      "@octo, past year: 0 commits, 0 PRs merged, 0 reviews, 0-day streak. Languages: no languages yet. 1 public repo · private work counted, not named.",
    );
  });
});
