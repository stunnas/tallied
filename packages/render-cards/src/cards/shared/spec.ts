// Which card to draw, from which figures: the one place a card's name becomes its spec, shared by the run
// (packages/action/src/draw-cards.ts) and the dashboard's Card studio, so a card in the studio is the card the run
// publishes. Each card's figures come from core, over the data file's past year, for all groups or for one scope.
import {
  activityFigures,
  type CARD_NAMES,
  type CardScope,
  commitStyleFigures,
  type DataFile,
  languagesFigures,
  profileFigures,
  projectsFigures,
  pullRequestsFigures,
  type ResolvedConfig,
  rhythmFigures,
  splitFigures,
} from "@tallied/core";
import type { CardLook, CardSpec } from "../../card/render.tsx";
import { activityCard } from "../activity.tsx";
import { commitStyleCard } from "../commit-style.tsx";
import { languagesCard } from "../languages.tsx";
import { profileCard } from "../profile.tsx";
import { projectsCard } from "../projects.tsx";
import { pullRequestsCard } from "../pull-requests.tsx";
import { rhythmCard } from "../rhythm.tsx";
import { splitCard } from "../split.tsx";

/** A card a run draws: one of the seven, or the Split card. */
export type DrawnCardName = (typeof CARD_NAMES)[number] | "split";

/**
 * The settings a card's figures read: the languages setting, and the profile card's trophy picks and color overrides.
 * A run's resolved config has them, and so does the look file the dashboard reads (core's look-file.ts).
 */
export interface CardSettings {
  readonly languages: ResolvedConfig["languages"];
  readonly cards: Pick<ResolvedConfig["cards"], "trophies" | "languageColorOverrides">;
}

/** The spec of `card` in `look`, from `file`: over all groups, or over `scope` (never for the Split card). */
export function cardSpecFor(
  card: DrawnCardName,
  file: DataFile,
  settings: CardSettings,
  login: string,
  look: CardLook,
  scope?: CardScope,
): CardSpec {
  switch (card) {
    case "profile":
      return profileCard(profileFigures(file, settings, login, scope), look);
    case "languages":
      return languagesCard(languagesFigures(file, settings, scope), look);
    case "activity":
      return activityCard(activityFigures(file, scope), look);
    case "rhythm":
      return rhythmCard(rhythmFigures(file, scope), look);
    case "pull-requests":
      return pullRequestsCard(pullRequestsFigures(file, scope), look);
    case "commit-style":
      return commitStyleCard(commitStyleFigures(file, scope), look);
    case "projects":
      return projectsCard(projectsFigures(file, scope), look);
    case "split":
      if (scope !== undefined) throw new Error("the Split card is drawn over all groups only");
      return splitCard(splitFigures(file), look);
  }
}
