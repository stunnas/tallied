// The browser tests' Pages site: the built dashboard from the Action's dist/dashboard/, beside a data file, cards and
// a README snippet, as a run publishes them. Each first path part is a site of its own:
//
// - /full/: data from core's publish test data, every card, and the Split card's tab (its card is in the snippet).
// - /no-split/: the same, but the snippet has no Split card, as before its first publish is approved.
// - /no-data/: no tallied.json yet.
// - /older/: a data file from an older Tallied.
//
// The cards are the examples gallery's Signal cards, so their figures don't match the data; the tests check the page,
// not the cards. Run by Playwright's webServer (playwright.config.ts): bun e2e/site.ts <port>.

import { join } from "node:path";
import { publish } from "@tallied/core";
import { collected, config, day, repo } from "@tallied/core/test-data";
import { escapeAttribute } from "@tallied/render-cards/escape";

const ROOT = join(import.meta.dir, "..", "..", "..");
const DIST = join(ROOT, "packages", "action", "dist", "dashboard");
const CARDS = join(ROOT, "examples", "layouts", "signal");
const PORT = Number(process.argv[2] ?? 4174);

const PUB = "R_kgDOpublic";
const PRIV = "R_kgDOnorow1";
/** Ten commits on three days, 24 and 25 November in a row; five public, five private (stats.test.ts uses the same). */
const DATA = JSON.stringify(
  publish(
    collected(
      [repo(PUB, "octo-cat/site", false, ["Studio"]), repo(PRIV, "octo-cat/secret", true, ["Studio"])],
      [day("2026-11-24", PUB, 3), day("2026-11-25", PUB, 2), day("2026-11-25", PRIV, 4), day("2026-11-30", PRIV, 1)],
    ),
    config(),
  ),
);

const CARD_NAMES = ["profile", "activity", "rhythm", "languages", "pull-requests", "commit-style", "projects", "split"];
/** The README snippet, as draw-cards.ts writes it: an <img> per wide card with its alt text, escaped. */
const snippet = (cards: readonly string[]) =>
  cards
    .map(
      (card) =>
        `<img src="https://octo-cat.github.io/stats/cards/${card}.svg" alt="${escapeAttribute(`The ${card} card: "${card}" & more`)}" dir="auto">`,
    )
    .join("\n");

type Site = "full" | "no-split" | "no-data" | "older";
const SITES: readonly Site[] = ["full", "no-split", "no-data", "older"];

function data(site: Site): Response {
  if (site === "no-data") return new Response("Not found", { status: 404 });
  const text = site === "older" ? DATA.replace(/"schemaVersion":"[^"]+"/, '"schemaVersion":"0.0.1"') : DATA;
  return new Response(text, { headers: { "content-type": "application/json" } });
}

Bun.serve({
  port: PORT,
  async fetch(request) {
    const [site, ...rest] = new URL(request.url).pathname.split("/").filter((part) => part !== "");
    if (!SITES.includes(site as Site)) return new Response("Not found", { status: 404 });
    const path = rest.join("/");
    if (path === "tallied.json") return data(site as Site);
    if (path === "cards/README.md") {
      return new Response(snippet(site === "no-split" ? CARD_NAMES.filter((c) => c !== "split") : CARD_NAMES));
    }
    const file =
      path === "dashboard" || path === "dashboard/"
        ? Bun.file(join(DIST, "index.html"))
        : /^dashboard\/[\w.-]+$/.test(path)
          ? Bun.file(join(DIST, path.slice("dashboard/".length)))
          : /^cards\/[\w-]+\.svg$/.test(path)
            ? Bun.file(join(CARDS, path.slice("cards/".length)))
            : undefined;
    return file !== undefined && (await file.exists())
      ? new Response(file)
      : new Response("Not found", { status: 404 });
  },
});
console.log(`The browser tests' site is on http://localhost:${PORT}/`);
