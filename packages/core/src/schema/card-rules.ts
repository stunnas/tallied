// The checks on the card settings a schema can't make, shared by tallied.yml (read-config.ts) and the look file
// (look-file.ts), so the run never writes a look file `readLookFile` would refuse: each language a color override names
// is one a card shows (a Linguist name counted as itself, or Other), each language languages.hide lists is one too (but
// not Other), named once, and each trophy the profile card picks is one of core's, named once.
import { countedLanguage, isKnownLanguage, OTHER_LANGUAGE } from "../languages/languages.ts";
import { TROPHY_IDS } from "../trophies/trophies.ts";
import { type Issue, pointer, repeatIssues } from "./issues.ts";

export interface CardPicks {
  readonly languageColorOverrides?: Readonly<Record<string, string>> | undefined;
  readonly trophies?: readonly string[] | undefined;
}

/**
 * The problems with languages.hide, each at its place (such as /languages/hide/1): a name Linguist doesn't give, one in
 * a Linguist group (its group is what's counted, so hide that), Other (which is never named) and a name listed twice.
 */
export function hiddenLanguageIssues(hide: readonly string[] | undefined): Issue[] {
  const list = hide ?? [];
  const issues: Issue[] = repeatIssues(
    list,
    (name) => name,
    (i) => pointer("languages", "hide", i),
    "lists this language twice",
  );
  list.forEach((name, i) => {
    const path = pointer("languages", "hide", i);
    if (name === OTHER_LANGUAGE) issues.push({ path, message: "is Other, which already holds what no name shows" });
    else if (!isKnownLanguage(name)) issues.push({ path, message: "isn't a language name Linguist gives" });
    else if (countedLanguage(name) !== name) {
      issues.push({ path, message: `counts as ${countedLanguage(name)}, its Linguist group; hide that instead` });
    }
  });
  return issues;
}

/** The problems with a settings object's picks, each at its place under `cards` (such as /cards/trophies/1): repeated
 * trophies, then language names, then trophies core doesn't have. */
export function cardPickIssues(cards: CardPicks | undefined): Issue[] {
  const trophies = cards?.trophies ?? [];
  const issues: Issue[] = repeatIssues(
    trophies,
    (id) => id,
    (i) => pointer("cards", "trophies", i),
    "repeats another trophy",
  );
  for (const name of Object.keys(cards?.languageColorOverrides ?? {})) {
    if (!isKnownLanguage(name) && name !== OTHER_LANGUAGE) {
      issues.push({
        path: pointer("cards", "languageColorOverrides", name),
        message: "isn't a language name Linguist gives, or Other",
      });
    } else if (name !== OTHER_LANGUAGE && countedLanguage(name) !== name) {
      // A language in a Linguist group is counted as its group, so its own name never reaches a card.
      issues.push({
        path: pointer("cards", "languageColorOverrides", name),
        message: `counts as ${countedLanguage(name)}, its Linguist group; set the color there`,
      });
    }
  }
  trophies.forEach((id, i) => {
    if (!TROPHY_IDS.includes(id)) issues.push({ path: pointer("cards", "trophies", i), message: "isn't a trophy" });
  });
  return issues;
}
