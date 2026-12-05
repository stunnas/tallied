// How a card says what it counts when it's scoped to one group or one repo (core's cards/scope.ts), the same way on
// every card: in its title, between the card's name and "past year", as the one piece of outside text there, so a long
// name is cut to fit rather than the card's name (the profile card, whose title is the login, names it beside its hero
// number instead); at the start of its meta line, "Only the Work group"; and in words at the start of its alt text and in
// the SVG's own title. A card over all groups is unchanged.

import type { TitlePart } from "./blocks.tsx";
import { reposText } from "./words.ts";

/** What a scoped card counts: a group by its label, or a repo by its name. */
export type ScopeLabel =
  | { readonly kind: "group"; readonly label: string }
  | { readonly kind: "repo"; readonly name: string };

/** A card over all groups names how many repos it counts; a scoped card names its group or repo instead. */
export type ReposOrScope =
  | { readonly scope?: undefined; readonly repos: { readonly public: number; readonly private?: number } }
  | { readonly scope: ScopeLabel; readonly repos?: undefined };

const scopeName = (scope: ScopeLabel) => (scope.kind === "group" ? scope.label : scope.name);

/**
 * The scope as a phrase: "the Work group", or "octo/hello". A label that already ends in "group" isn't given a second
 * one ("the Platform group").
 */
export function scopePhrase(scope: ScopeLabel): string {
  if (scope.kind === "repo") return scope.name;
  return /\bgroup$/i.test(scope.label) ? `the ${scope.label}` : `the ${scope.label} group`;
}

/** "Rhythm · past year", or "Rhythm · Work · past year" with the scope isolated. */
export function scopedTitle(card: string, scope: ScopeLabel | undefined): TitlePart[] {
  if (scope === undefined) return [{ text: `${card} · past year` }];
  return [{ text: `${card} · ` }, { text: scopeName(scope), isolate: true }, { text: " · past year" }];
}

/** What a scoped card counts, as its meta line opens: "Only the Work group", "Only octo/hello". */
export const onlyText = (scope: ScopeLabel) => `Only ${scopePhrase(scope)}`;

/** A card's meta line, opened with what it counts when it's scoped. */
export const withScope = (meta: string, scope: ScopeLabel | undefined) =>
  scope === undefined ? meta : `${onlyText(scope)} · ${meta}`;

/** The meta line of a card that counts repos: "Across 12 repos · …" over all groups, "Only the Work group" scoped. */
export function acrossOrScope(figures: ReposOrScope, separator?: string): string {
  return figures.scope === undefined ? `Across ${reposText(figures.repos, separator)}` : onlyText(figures.scope);
}

/** " for the Work group", " for octo/hello", or nothing for a card over all groups. */
export const spokenFor = (scope: ScopeLabel | undefined) => (scope === undefined ? "" : ` for ${scopePhrase(scope)}`);

/** How the alt text opens: "Rhythm, past year", or "Rhythm for the Work group, past year". */
export const spokenLead = (card: string, scope: ScopeLabel | undefined) => `${card}${spokenFor(scope)}, past year`;

/**
 * The SVG's own title: "Tallied rhythm card", or "Tallied rhythm card for the Work group"; for a card about someone,
 * "Tallied profile card for @octo-cat", and scoped, "…for @octo-cat, the Work group only".
 */
export function svgTitle(card: string, scope: ScopeLabel | undefined, subject?: string): string {
  if (subject === undefined) return `Tallied ${card} card${spokenFor(scope)}`;
  return `Tallied ${card} card for ${subject}${scope === undefined ? "" : `, ${scopePhrase(scope)} only`}`;
}
