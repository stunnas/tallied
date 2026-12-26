// The profile card end to end: core works out its figures from a data file and render-cards draws them, so the two
// must agree on the figures' shape, the trophies and the language names logos are kept for.

import { describe, expect, test } from "bun:test";
import {
  CARD_LANGUAGES,
  CARD_LANGUAGE_COLORS as CONFIG_LANGUAGE_COLORS,
  CARD_LANGUAGE_LOGOS as CONFIG_LANGUAGE_LOGOS,
  CARD_LANGUAGE_MARKS as CONFIG_LANGUAGE_MARKS,
  CARD_LAYOUTS as CONFIG_LAYOUTS,
  CARD_MODES as CONFIG_MODES,
  CARD_PRESET_COLORED as CONFIG_PRESET_COLORED,
  CARD_PRESETS as CONFIG_PRESETS,
  countedLanguage,
  type DataFile,
  isKnownLanguage,
  OTHER_LANGUAGE,
  type ProfileFigures,
  profileFigures,
  SCHEMA_VERSION,
  TROPHY_IDS,
} from "@tallied/core";
import {
  CARD_LAYOUTS,
  CARD_MODES,
  type ProfileFigures as DrawnFigures,
  LANGUAGE_COLOR_SOURCES,
  LANGUAGE_COLORS,
  LANGUAGE_LOGO_RULES,
  LANGUAGE_LOGOS,
  LANGUAGE_MARKS,
  PRESET_COLORED,
  PRESETS,
  profileCard,
  renderCard,
  TROPHY_ICONS,
} from "@tallied/render-cards";

// core and render-cards each declare the figures; each must be the other.
const sameFigures: [
  ProfileFigures extends DrawnFigures ? true : false,
  DrawnFigures extends ProfileFigures ? true : false,
] = [true, true];
void sameFigures;

const FONTS = new URL("../../render-cards/fonts/", import.meta.url);

describe("the profile card from a data file", () => {
  test("tallied.yml offers exactly the layouts, presets, modes and language color, mark and logo settings render-cards draws", () => {
    expect([...CONFIG_LAYOUTS]).toEqual([...CARD_LAYOUTS]);
    expect([...CONFIG_PRESETS].sort()).toEqual([...PRESETS].sort());
    expect([...CONFIG_MODES]).toEqual([...CARD_MODES]);
    expect([...CONFIG_LANGUAGE_COLORS]).toEqual([...LANGUAGE_COLOR_SOURCES]);
    expect([...CONFIG_LANGUAGE_MARKS]).toEqual([...LANGUAGE_MARKS]);
    expect([...CONFIG_LANGUAGE_LOGOS]).toEqual([...LANGUAGE_LOGO_RULES]);
    expect([...CONFIG_PRESET_COLORED] as string[]).toEqual([...PRESET_COLORED]);
  });

  test("render-cards has an icon for every trophy core can earn, and none for another", () => {
    expect(Object.keys(TROPHY_ICONS).sort()).toEqual([...TROPHY_IDS].sort());
  });

  test("every language logo is for a language name core publishes, and never Other", () => {
    // These four are in a Linguist group, so core counts them as the group (as Python, CSS, HCL and INI) and never
    // draws them; their removal from the logo set is a follow-up.
    const grouped = ["EditorConfig", "NumPy", "PostCSS", "Terraform Template"];
    for (const name of Object.keys(LANGUAGE_LOGOS)) {
      expect([name, isKnownLanguage(name)]).toEqual([name, true]);
      expect([name, countedLanguage(name) === name]).toEqual([name, !grouped.includes(name)]);
    }
    expect(Object.hasOwn(LANGUAGE_LOGOS, OTHER_LANGUAGE)).toBe(false);
  });

  test("core shows no more languages than render-cards has colors for, beside Other's", () => {
    expect(CARD_LANGUAGES + 1).toBe(LANGUAGE_COLORS.length);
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
        privateGroups: [],
        retiredNumbers: [],
        namedRepos: [],
        namedOwners: [],
        showCount: false,
        firstReviewTimes: false,
        splitCard: false,
        contributionsElsewhere: false,
      },
      repos: [{ key: "r1", kind: "public", name: "octo/one" }],
      days: [],
      repoDays: [],
    };
    const figures = profileFigures(
      file,
      { languages: { top: 5, minShare: 0.01, hide: [] }, cards: { trophies: [] } },
      "octo",
    );
    const card = await renderCard(
      profileCard(figures, { layout: "signal", preset: "signal", mode: "auto", width: "narrow" }),
      FONTS,
    );
    expect(card.alt).toBe(
      "@octo, past year: 0 commits (merge commits skipped), 0 PRs merged, 0 reviews, 0-day streak. Languages: no languages yet. 1 public repo (private work counted, not named).",
    );
  });
});
