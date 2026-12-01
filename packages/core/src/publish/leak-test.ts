// The leak test: everything the run would publish is checked here before anything is uploaded, and any violation
// stops the run. It combines the text scan over every output file with the figure check on the data file.
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import type { Collected } from "./collected.ts";
import { checkFigures, type FigureViolation, type Publisher } from "./leak-figures.ts";
import { type LeakTerms, type OutputFile, scanText, type TextViolation } from "./leak-text.ts";
import { publish } from "./publish.ts";

export type LeakViolation = TextViolation | FigureViolation;

export interface LeakInput {
  readonly collected: Collected;
  readonly config: ResolvedConfig;
  readonly dataFile: DataFile;
  /** Every file that would be published, the data file's own text included. */
  readonly files: readonly OutputFile[];
  /** Terms beyond what `collected` and `config` already give (emails, unnamed owners, forbidden words). */
  readonly terms: Omit<LeakTerms, "privateRepoNames" | "publishedWords">;
  /** The filter under test; defaults to publish(). Tests pass a broken one to prove the check catches it. */
  readonly publisher?: Publisher;
}

export function leakTest(input: LeakInput): LeakViolation[] {
  const named = new Set(input.config.named.repos);
  const privateRepoNames = input.collected.repos.filter((r) => r.private && !named.has(r.id)).map((r) => r.name);
  const publishedWords = [
    ...input.dataFile.repos.filter((r) => r.kind !== "anonymous").map((r) => r.name.split("/").at(-1) ?? r.name),
    ...input.dataFile.settings.groups.map((g) => g.label),
    ...input.dataFile.days.flatMap((d) => d.languages.map((l) => l.name)),
  ];
  return [
    ...scanText(input.files, { ...input.terms, privateRepoNames, publishedWords }),
    ...checkFigures(input.collected, input.config, input.dataFile, input.publisher ?? publish),
  ];
}
