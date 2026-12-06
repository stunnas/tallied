/** @jsxImportSource @tallied/render-cards */
// The profile card, in the layout its look names (profile/signal.tsx, profile/instrument.tsx, profile/ledger.tsx),
// each as its approved design draws it, with the pieces every card shares in shared/ and the trophy row in
// profile/trophies.tsx. Every layout says the same
// things: the login, commits, PRs merged and reviews in the past year, the current streak, up to four languages and
// Other, an optional row of up to three trophies, and a meta line counting repos, private ones never named (or, on a
// scoped card, naming its group or repo); and, when there were any, the past year's contributions elsewhere (a pill in
// Signal, the meta line in Instrument and Ledger). So the
// card's <desc> and alt text are the same in every layout.
//
// It takes figures, not the data file: what each figure counts is core's job (core's cards/profile.ts, whose
// ProfileFigures this mirrors; the Action's profile-card test keeps the two in step). A logo whose licence asks for
// credit puts it in the card's <metadata>.

import type { CardText } from "../card/fonts.ts";
import type { CardLayout, CardLook, CardSpec, Layout, LayoutContext } from "../card/render.tsx";
import { instrument, instrumentTexts } from "./profile/instrument.tsx";
import { ledger, ledgerTexts } from "./profile/ledger.tsx";
import { signal, signalTexts } from "./profile/signal.tsx";
import type { ProfileFigures, Texts } from "./profile/texts.ts";
import { textsOf } from "./profile/texts.ts";
import { metaTexts } from "./shared/blocks.tsx";
import { logoCredits } from "./shared/languages.tsx";
import { spokenFor, svgTitle } from "./shared/scope.ts";
import { count, plural } from "./shared/words.ts";

export type { ProfileFigures } from "./profile/texts.ts";
export { LANGUAGE_COLORS } from "./shared/languages.tsx";

export type ProfileLook = CardLook;

interface ProfileLayout {
  /** The texts only this layout fits, beside the trophies and meta line every layout draws. */
  texts(t: Texts, figures: ProfileFigures, look: CardLook): CardText[];
  draw(ctx: LayoutContext, figures: ProfileFigures, t: Texts, look: CardLook): Layout;
}

const LAYOUTS: Readonly<Record<CardLayout, ProfileLayout>> = {
  signal: { texts: signalTexts, draw: signal },
  instrument: { texts: instrumentTexts, draw: instrument },
  ledger: { texts: ledgerTexts, draw: ledger },
};

/**
 * Everything the card says, in words, for its <desc> and alt text, read as sentences rather than as the card's "·" lists,
 * plus that its commit total skips merge commits, which the drawn card doesn't say.
 */
function description(figures: ProfileFigures, t: Texts): string {
  const languages = t.languages.length === 0 ? "no languages yet" : t.languages.map((l) => l.text).join(", ");
  const trophies = t.trophies.length === 0 ? "" : ` Trophies: ${t.trophies.join(", ")}.`;
  const commits = plural(figures.commits, "commit", "commits");
  const pills = t.pills
    .filter((p) => p.elsewhere !== true)
    .map((p) => p.text)
    .join(", ");
  const elsewhere =
    figures.elsewhere === undefined
      ? ""
      : ` ${plural(figures.elsewhere, "contribution", "contributions")} in private repos no source reads, counted by GitHub.`;
  // A scoped card's alt text names its scope at the start, so it doesn't repeat it at the end as the meta line does.
  const repos =
    figures.scope !== undefined
      ? ""
      : figures.repos.private === undefined
        ? ` ${plural(figures.repos.public, "public repo", "public repos")} (private work counted, not named).`
        : ` ${plural(figures.repos.public + figures.repos.private, "repo", "repos")}, ${count(figures.repos.private)} of them private (counted, not named).`;
  return `@${figures.login}${spokenFor(figures.scope)}, past year: ${commits} (merge commits skipped), ${pills}. Languages: ${languages}.${trophies}${repos}${elsewhere}`;
}

export function profileCard(figures: ProfileFigures, look: ProfileLook): CardSpec {
  if (!Object.hasOwn(LAYOUTS, look.layout)) throw new Error(`"${look.layout}" isn't a card layout`);
  const layout = LAYOUTS[look.layout];
  const t = textsOf(figures, look);
  return {
    look,
    title: svgTitle("profile", figures.scope, `@${figures.login}`),
    description: description(figures, t),
    colors: t.colors,
    // A credit travels only with a logo the card draws: not with one shown as three dots in this card's mode.
    credits: logoCredits(t.languages, look.mode),
    texts: [
      ...layout.texts(t, figures, look),
      ...t.trophies.map((text) => ({ style: "caption" as const, text })),
      ...metaTexts(t.meta),
    ],
    layout: (ctx) => layout.draw(ctx, figures, t, look),
  };
}
