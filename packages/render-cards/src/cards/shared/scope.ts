// How a card says what it counts when it's scoped to one group or one repo (core's cards/scope.ts): the scope goes in
// its title, between the card's name and "past year", as the one piece of outside text there, so a long name is cut
// to fit rather than the card's name; the meta line says it again in place of the repo count; and the alt text says it
// in words. A card over all groups is unchanged.

import type { TitlePart } from "./blocks.tsx";
import { reposText } from "./words.ts";

/** What a scoped card counts: a group by its label, or a repo by its name. */
export type ScopeLabel =
  | { readonly kind: "group"; readonly label: string }
  | { readonly kind: "repo"; readonly name: string };

/** The scope's own words: the group's label or the repo's name. */
export const scopeName = (scope: ScopeLabel) => (scope.kind === "group" ? scope.label : scope.name);

/** "Rhythm · past year", or "Rhythm · Work · past year" with the scope isolated. */
export function scopedTitle(card: string, scope: ScopeLabel | undefined): TitlePart[] {
  if (scope === undefined) return [{ text: `${card} · past year` }];
  return [{ text: `${card} · ` }, { text: scopeName(scope), isolate: true }, { text: " · past year" }];
}

/** What a scoped card counts, as its meta line says it: "Only the Work group", "Only octo/hello". */
export function onlyText(scope: ScopeLabel): string {
  return scope.kind === "group" ? `Only the ${scope.label} group` : `Only ${scope.name}`;
}

/** The repo count a card's meta line gives, or for a scoped card what it counts. */
export function reposOrScope(
  repos: { readonly public: number; readonly private?: number } | undefined,
  scope: ScopeLabel | undefined,
  separator?: string,
): string {
  if (scope !== undefined) return onlyText(scope);
  if (repos === undefined) throw new Error("a card over all groups needs its repo count");
  return reposText(repos, separator);
}

/** How the alt text opens: "Rhythm, past year", or "Rhythm for the Work group, past year". */
export function spokenLead(card: string, scope: ScopeLabel | undefined): string {
  if (scope === undefined) return `${card}, past year`;
  return scope.kind === "group"
    ? `${card} for the ${scope.label} group, past year`
    : `${card} for ${scope.name}, past year`;
}
