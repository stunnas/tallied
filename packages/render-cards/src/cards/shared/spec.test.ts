import { expect, test } from "bun:test";
import { CARD_NAMES, publish } from "@tallied/core";
import { config, smallYear } from "@tallied/core/test-data";
import { cardSpecFor } from "./spec.ts";

const file = publish(smallYear(), config());
const look = { layout: "signal", preset: "signal", mode: "auto", width: "wide" } as const;

test("each of the seven cards and the Split card has a spec, titled for its card", () => {
  for (const card of [...CARD_NAMES, "split"] as const) {
    expect([card, typeof cardSpecFor(card, file, config(), "octo-cat", look).title]).toEqual([card, "string"]);
  }
});

test("the Split card is drawn over all groups only", () => {
  expect(() => cardSpecFor("split", file, config(), "octo-cat", look, { group: "Studio" })).toThrow(
    "the Split card is drawn over all groups only",
  );
});
