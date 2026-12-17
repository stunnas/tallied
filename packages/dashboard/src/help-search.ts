// Help's filters, apart from the page so they can be tested: search, "I want to" (fix, change or understand) and "Only
// my setup", which hides the sections the reader's setup shows don't apply to them.

import type { Setup } from "./help-setup.ts";
import { type Need, type Section, sectionText, TOPICS, type Topic } from "./help-topics.ts";

export interface Filter {
  /** What's typed in the search box. */
  readonly query: string;
  readonly need: Need | "all";
  readonly mine: boolean;
}

/** A section a search found, with the line it found it in. */
export interface Hit {
  readonly topic: Topic;
  readonly section: Section;
  readonly snippet: string;
}

/** The search's words, lowercased; none for a blank box. */
export const termOf = (query: string) => query.trim().toLowerCase().replace(/\s+/g, " ");

/** Whether a section passes "I want to" and "Only my setup". */
function kept(section: Section, filter: Filter, setup: Setup): boolean {
  if (filter.need !== "all" && section.need !== filter.need) return false;
  return !(filter.mine && section.applies?.(setup) === false);
}

/** A topic's sections that pass the filters, search aside. */
export function shownSections(topic: Topic, filter: Filter, setup: Setup): readonly Section[] {
  return topic.sections.filter((section) => kept(section, filter, setup));
}

/** How many sections each "I want to" choice would show, under "Only my setup" as it's set. */
export function needCounts(mine: boolean, setup: Setup): Readonly<Record<Need | "all", number>> {
  const counts = { all: 0, fix: 0, change: 0, understand: 0 };
  for (const topic of TOPICS) {
    for (const section of shownSections(topic, { query: "", need: "all", mine }, setup)) {
      counts.all++;
      counts[section.need]++;
    }
  }
  return counts;
}

/**
 * The sections the search finds, in the contents' order: every word of the search in the section's text. The snippet is
 * the line holding the first word (or the title), cut to about `width` characters around it.
 */
export function search(filter: Filter, setup: Setup, width = 140): readonly Hit[] {
  const term = termOf(filter.query);
  if (term === "") return [];
  const words = term.split(" ");
  const hits: Hit[] = [];
  for (const topic of TOPICS) {
    for (const section of shownSections(topic, filter, setup)) {
      const text = sectionText(section);
      const low = `${topic.title}\n${text}`.toLowerCase();
      if (!words.every((word) => low.includes(word))) continue;
      const first = words[0] ?? "";
      const lines = text.split("\n").slice(1);
      const line = lines.find((l) => l.toLowerCase().includes(first)) ?? lines[0] ?? "";
      hits.push({ topic, section, snippet: around(line, first, width) });
    }
  }
  return hits;
}

/** `line` cut to about `width` characters around `word`, with an ellipsis where it's cut. */
export function around(line: string, word: string, width: number): string {
  if (line.length <= width) return line;
  const at = Math.max(0, line.toLowerCase().indexOf(word));
  const start = Math.max(0, Math.min(at - Math.floor(width / 3), line.length - width));
  const cut = line.slice(start, start + width);
  return `${start > 0 ? "…" : ""}${cut.trim()}${start + width < line.length ? "…" : ""}`;
}

/** A piece of text and whether it's one of the search's words, for highlighting. */
export interface Piece {
  readonly text: string;
  readonly hit: boolean;
}

/** `text` split at the search's words, each found word its own piece, ignoring case. */
export function pieces(text: string, query: string): readonly Piece[] {
  const words = termOf(query)
    .split(" ")
    .filter((w) => w !== "");
  if (words.length === 0) return [{ text, hit: false }];
  const low = text.toLowerCase();
  const out: Piece[] = [];
  let i = 0;
  while (i < text.length) {
    let next = -1;
    let length = 0;
    for (const word of words) {
      const j = low.indexOf(word, i);
      if (j !== -1 && (next === -1 || j < next || (j === next && word.length > length))) {
        next = j;
        length = word.length;
      }
    }
    if (next === -1) {
      out.push({ text: text.slice(i), hit: false });
      break;
    }
    if (next > i) out.push({ text: text.slice(i, next), hit: false });
    out.push({ text: text.slice(next, next + length), hit: true });
    i = next + length;
  }
  return out;
}
