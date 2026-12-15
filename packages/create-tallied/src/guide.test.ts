import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CARDS_STEP, DETAILS_STEP, FIRST_RUN, GUIDE_URL, INSTALL_STEP, NEXT_STEP } from "./guide.ts";

/** GitHub's anchor for a heading: lowercase, punctuation dropped, spaces as hyphens. */
const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\w\- ]/g, "")
    .replaceAll(" ", "-");

test("every step the messages link to is a heading in the guide, by title and anchor", () => {
  const guide = readFileSync(new URL("../../../template/README.md", import.meta.url), "utf8");
  const headings = [...guide.matchAll(/^## (.+)$/gm)].map((m) => m[1] ?? "");
  for (const step of [NEXT_STEP, DETAILS_STEP, INSTALL_STEP, FIRST_RUN, CARDS_STEP]) {
    expect(headings).toContain(step.title);
    expect(step.url).toBe(`${GUIDE_URL}#${anchorOf(step.title)}`);
  }
});
