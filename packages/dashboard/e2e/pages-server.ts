// The browser tests' Pages site: the built dashboard from the Action's dist/dashboard/, beside a data file, cards,
// every trophy's tile, a README snippet, and the root page at each site's own address, as a run publishes them. Each
// first path part is a site of its own:
//
// - /full/: data from core's small year (publish-test-data.ts), every card, the Split card's tab (its card is in the
//   snippet), the card settings (cards/look.json) the Card studio draws with, and where its sign-in Worker is
//   (dashboard/sign-in.json).
// - /no-split/: the same, but the snippet has no Split card, as before its first publish is approved.
// - /no-snippet/: no cards/README.md, so no alt texts from the run (and no Split tab), and no cards/look.json, so the
//   Card studio says the card settings aren't published yet.
// - /no-data/: no tallied.json yet.
// - /older/: a data file from an older Tallied.
// - /broken/: a tallied.json that isn't JSON.
//
// Each site's dashboard has only the language logos a run publishes for its data: TypeScript's.
//
// The cards are the examples gallery's Signal cards, and the trophy tiles its tiles, so their figures don't match the
// data; the tests check the page, not the cards. Run by Playwright's webServer (playwright.config.ts):
// bun e2e/pages-server.ts <port>. It listens on
// 127.0.0.1 only.

import { join } from "node:path";
import { dataFileLanguages, lookFile, lookFileText, publish } from "@tallied/core";
import { config, smallYear } from "@tallied/core/test-data";
import { escapeAttribute } from "@tallied/render-cards/escape";
import { DASHBOARD_LOGOS, forLanguages } from "../../action/src/dashboard.ts";
import { runAlt } from "./run-alt.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");
const DIST = join(ROOT, "packages", "action", "dist", "dashboard");
const CARDS = join(ROOT, "examples", "layouts", "signal");
/** The examples gallery's trophy tiles, each in its own folder: <id>/<id>.svg, drawn at its top level. */
const TROPHY_TILES = join(ROOT, "examples", "trophies");
const PORT = Number(process.argv[2]);
if (!Number.isInteger(PORT) || PORT <= 0) throw new Error("Give the port: bun e2e/pages-server.ts <port>.");

/** The data file a run would publish for core's small year: ten commits on three days, five public. */
const FILE = publish(smallYear(), config());
const DATA = JSON.stringify(FILE);
/** The logo files a run publishes for that data, by the run's own rule: only its languages' (forLanguages). */
const PUBLISHED_LOGOS = new Set(
  forLanguages(
    Object.values(DASHBOARD_LOGOS).map((hash) => ({ path: `dashboard/logos/${hash}.json`, text: "" })),
    dataFileLanguages(FILE),
  ).map((file) => file.path.slice("dashboard/".length)),
);
/** The card settings the run would publish beside the cards, for octo-cat (the snippet's account). */
const LOOK = lookFileText(lookFile(config(), "octo-cat"));

const CARD_NAMES = ["profile", "activity", "rhythm", "languages", "pull-requests", "commit-style", "projects", "split"];
/** The README snippet, as draw-cards.ts writes it: an <img> per wide card with its alt text, escaped. */
const snippet = (cards: readonly string[]) =>
  cards
    .map(
      (card) =>
        `<img src="https://octo-cat.github.io/stats/cards/${card}.svg" alt="${escapeAttribute(runAlt(card))}" dir="auto">`,
    )
    .join("\n");

type SiteVariant = "full" | "no-split" | "no-snippet" | "no-data" | "older" | "broken";
const VARIANTS: readonly SiteVariant[] = ["full", "no-split", "no-snippet", "no-data", "older", "broken"];

function data(site: SiteVariant): Response {
  if (site === "no-data") return new Response("Not found", { status: 404 });
  if (site === "broken") return new Response("{ not json", { headers: { "content-type": "application/json" } });
  const text = site === "older" ? DATA.replace(/"schemaVersion":"[^"]+"/, '"schemaVersion":"0.0.1"') : DATA;
  return new Response(text, { headers: { "content-type": "application/json" } });
}

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  async fetch(request) {
    const [site, ...rest] = new URL(request.url).pathname.split("/").filter((part) => part !== "");
    if (!VARIANTS.includes(site as SiteVariant)) return new Response("Not found", { status: 404 });
    const path = rest.join("/");
    if (path === "tallied.json") return data(site as SiteVariant);
    if (path === "cards/look.json") {
      // No look file where there's no snippet either: a site from before Tallied published it.
      if (site === "no-snippet") return new Response("Not found", { status: 404 });
      return new Response(LOOK, { headers: { "content-type": "application/json" } });
    }
    // Where the sign-in Worker is: named on the full site only, as a run does when TALLIED_SIGN_IN_URL is set; the
    // others publish the empty file a run publishes without it.
    if (path === "dashboard/sign-in.json") {
      return Response.json(site === "full" ? { url: "https://tallied-sign-in.octo-cat.workers.dev" } : {});
    }
    if (path === "cards/README.md") {
      if (site === "no-snippet") return new Response("Not found", { status: 404 });
      return new Response(snippet(site === "no-split" ? CARD_NAMES.filter((c) => c !== "split") : CARD_NAMES));
    }
    const file =
      // The site's own address: the run publishes the root page there.
      path === ""
        ? Bun.file(join(DIST, "site-index.html"))
        : path === "dashboard" || path === "dashboard/"
          ? Bun.file(join(DIST, "index.html"))
          : /^dashboard\/(fonts\/[0-9a-f]{64}\.txt|[\w.-]+)$/.test(path) ||
              PUBLISHED_LOGOS.has(path.slice("dashboard/".length))
            ? Bun.file(join(DIST, path.slice("dashboard/".length)))
            : /^cards\/[\w-]+\.svg$/.test(path)
              ? Bun.file(join(CARDS, path.slice("cards/".length)))
              : /^cards\/trophies\/[\w-]+\.svg$/.test(path)
                ? Bun.file(
                    join(
                      TROPHY_TILES,
                      path.slice("cards/trophies/".length, -".svg".length),
                      path.slice("cards/trophies/".length),
                    ),
                  )
                : undefined;
    return file !== undefined && (await file.exists())
      ? new Response(file)
      : new Response("Not found", { status: 404 });
  },
});
console.log(`The browser tests' site is on http://127.0.0.1:${PORT}/`);
