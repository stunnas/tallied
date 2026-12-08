import { expect, test } from "bun:test";
import {
  activityFigures,
  CARD_NAMES,
  commitStyleFigures,
  languagesFigures,
  profileFigures,
  projectsFigures,
  publish,
  pullRequestsFigures,
  rhythmFigures,
  splitFigures,
} from "@tallied/core";
import { config, smallYear } from "@tallied/core/test-data";
import type { CardSpec } from "../../card/render.tsx";
import { activityCard } from "../activity.tsx";
import { commitStyleCard } from "../commit-style.tsx";
import { languagesCard } from "../languages.tsx";
import { profileCard } from "../profile.tsx";
import { projectsCard } from "../projects.tsx";
import { pullRequestsCard } from "../pull-requests.tsx";
import { rhythmCard } from "../rhythm.tsx";
import { splitCard } from "../split.tsx";
import { cardLookFor, cardSpecFor } from "./spec.ts";

/** What tells two specs apart: the card's title and its description, which names its figures (specs hold functions). */
const shown = (spec: CardSpec) => ({ title: spec.title, description: spec.description });

const file = publish(smallYear(), config());
const look = { layout: "signal", preset: "signal", mode: "auto", width: "wide" } as const;

test("each of the seven cards and the Split card is that card's own spec, from its own builder", () => {
  const settings = config();
  const builders = {
    profile: () => profileCard(profileFigures(file, settings, "octo-cat"), look),
    languages: () => languagesCard(languagesFigures(file, settings), look),
    activity: () => activityCard(activityFigures(file), look),
    rhythm: () => rhythmCard(rhythmFigures(file), look),
    "pull-requests": () => pullRequestsCard(pullRequestsFigures(file), look),
    "commit-style": () => commitStyleCard(commitStyleFigures(file), look),
    projects: () => projectsCard(projectsFigures(file), look),
    split: () => splitCard(splitFigures(file), look),
  } as const;
  for (const card of [...CARD_NAMES, "split"] as const) {
    expect([card, shown(cardSpecFor(card, file, settings, "octo-cat", look))]).toEqual([card, shown(builders[card]())]);
  }
  // And no two cards look alike by it, so the comparison above would catch two swapped cards.
  const seen = Object.values(builders).map((build) => JSON.stringify(shown(build())));
  expect(new Set(seen).size).toBe(seen.length);
});

test("draws a card over one scope when given one", () => {
  const scope = { group: "Studio" } as const;
  expect(shown(cardSpecFor("activity", file, config(), "octo-cat", look, scope))).toEqual(
    shown(activityCard(activityFigures(file, scope), look)),
  );
  expect(shown(cardSpecFor("activity", file, config(), "octo-cat", look, scope))).not.toEqual(
    shown(cardSpecFor("activity", file, config(), "octo-cat", look)),
  );
});

test("cardLookFor takes the settings' look at a width, with a chosen layout, preset or mode in its place", () => {
  const cards = { ...config().cards, languageColors: "preset" as const };
  expect(cardLookFor(cards, "narrow")).toEqual({
    layout: cards.layout,
    preset: cards.preset,
    mode: cards.mode,
    width: "narrow",
    languageMarks: cards.languageMarks,
    languageLogos: cards.languageLogos,
    languageColors: "preset",
  });
  expect(cardLookFor(config().cards, "wide", { layout: "ledger", preset: "matrix", mode: "light" })).toMatchObject({
    layout: "ledger",
    preset: "matrix",
    mode: "light",
    width: "wide",
  });
  expect("languageColors" in cardLookFor(config().cards, "wide")).toBe(false);
  expect(cardLookFor(config().cards, "wide", { languageMarks: "square" }).languageMarks).toBe("square");
});

test("the Split card is drawn over all groups only", () => {
  expect(() => cardSpecFor("split", file, config(), "octo-cat", look, { group: "Studio" })).toThrow(
    "the Split card is drawn over all groups only",
  );
});
