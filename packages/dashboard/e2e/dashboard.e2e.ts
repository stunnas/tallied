// The dashboard in a real browser: the Overview's figures, the stat deck's keyboard, focus and buttons, card alt
// texts, the Split tab, the Trophies tab's tiles and filters, the problem states, the layout at phone, tablet and
// desktop widths, light and dark, Settings' read-only view, signing in to Settings and its draft, its marks and What
// strangers see, Approve and run on
// the Overview, the accessibility checks (an axe scan, a focus outline at every Tab stop, 24px controls, 200% zoom and
// reduced motion), and no console errors (security-policy violations included) once the page has loaded. The site is
// e2e/pages-server.ts; its data is core's small year (ten commits, five public).

import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { SCHEMA_VERSION } from "@tallied/core";
import TOKENS from "../../../tokens/tallied.tokens.json" with { type: "json" };
import LOGOS from "../../action/src/dashboard-logos.json" with { type: "json" };
import { runAlt } from "./run-alt.ts";

/** Console errors and uncaught errors while the page is open, which it should have none of. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
}

/**
 * Opens a site's dashboard, or one of its pages by its hash, and waits until everything it loads (data, snippet, card,
 * icon) has arrived.
 */
async function open(page: Page, site: string, hash = ""): Promise<void> {
  await page.goto(`/${site}/dashboard/${hash}`);
  await page.waitForLoadState("networkidle");
}

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const card = (page: Page) => page.getByRole("tabpanel").getByRole("img");
const live = (page: Page) => page.locator("#deck-said");
/**
 * Every element in the header and main whose box runs past the window, by tag and class. The page clips sideways
 * overflow, so the document never scrolls: each box is measured instead. Left out: the tab chips, which scroll
 * sideways on phones by design (the strip itself is still measured), and screen-reader-only text, clipped on purpose.
 */
function overflowing(): string[] {
  return (
    [...document.querySelectorAll("header *, main *")]
      // The deck's tabs and the studio's filmstrip scroll sideways on a phone, so their items may sit past the edge.
      .filter((el) => !el.parentElement?.closest("[role=tablist], [data-scrolls-sideways]") && !el.closest(".sr-only"))
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.right > window.innerWidth + 0.5 || box.left < -0.5);
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}`)
  );
}

test.describe("the Overview", () => {
  test("shows the year's commits and its four figures, and loads with no console errors", async ({ page }) => {
    const problems = watch(page);
    // Six hours after the data file was made (core's test data is generated at 2026-12-01 06:00 UTC).
    await page.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
    await open(page, "full");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("10 commits in the past year.");
    const hero = page.locator("section", { has: page.getByRole("heading", { level: 1 }) });
    for (const [label, value] of [
      ["Pull requests merged", "10"],
      ["Reviews given", "10"],
      ["Active days", "3"],
    ] as const) {
      await expect(hero.locator("dt", { hasText: label }).locator("+ dd")).toHaveText(value);
    }
    await expect(hero.locator("dt", { hasText: "Current streak" }).locator("+ dd")).toHaveText("1 day");
    await expect(page.getByRole("status")).toHaveText("Updated 6 hours ago");
    await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    expect(problems).toEqual([]);
  });

  test("the site's own address opens the dashboard, with no console errors", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/full/");
    await page.waitForURL("**/full/dashboard/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("10 commits in the past year.");
    expect(problems).toEqual([]);
  });

  test("the tab icon is served from the site", async ({ page }) => {
    const response = await page.request.get("/full/dashboard/icon.svg");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/svg+xml");
  });

  test("each card is shown with the alt text the run wrote for it, following the selected tab", async ({ page }) => {
    await open(page, "full");
    await expect(card(page)).toHaveAccessibleName(runAlt("activity"));
    await tab(page, "Rhythm").click();
    await expect(card(page)).toHaveAccessibleName(runAlt("rhythm"));
  });

  test("without the run's snippet, each card is named by its tab, and there's no Split tab", async ({ page }) => {
    await open(page, "no-snippet");
    await expect(card(page)).toHaveAccessibleName("Activity card");
    await expect(page.getByRole("tab")).toHaveCount(7);
  });

  test("the Split card's tab shows only once the run publishes that card", async ({ page }) => {
    await open(page, "full");
    await expect(page.getByRole("tab")).toHaveCount(8);
    await expect(tab(page, "Public and private")).toBeVisible();
    await open(page, "no-split");
    // The snippet has arrived (its alt texts are in use), and still no Split tab.
    await expect(card(page)).toHaveAccessibleName(runAlt("activity"));
    await expect(page.getByRole("tab")).toHaveCount(7);
    await expect(tab(page, "Public and private")).toHaveCount(0);
  });
});

test.describe("the stat deck", () => {
  test("Tab reaches the selected tab, then the panel; the other tabs are skipped", async ({ page }) => {
    await open(page, "full");
    for (let presses = 0; presses < 10; presses++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement?.getAttribute("role") === "tab")) break;
    }
    await expect(tab(page, "Activity")).toBeFocused();
    const tabindexes = async () =>
      page.getByRole("tab").evaluateAll((tabs) => tabs.map((t) => t.getAttribute("tabindex")));
    expect(await tabindexes()).toEqual(["0", "-1", "-1", "-1", "-1", "-1", "-1", "-1"]);
    await page.keyboard.press("ArrowRight");
    expect(await tabindexes()).toEqual(["-1", "0", "-1", "-1", "-1", "-1", "-1", "-1"]);
    // Past the buttons beside the tabs (shown on wider screens) to the panel, which is named by its tab; Tab never
    // lands on another tab on the way.
    for (let presses = 0; presses < 4; presses++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).not.toBe("tab");
      if (await page.getByRole("tabpanel", { name: "Rhythm" }).evaluate((el) => el === document.activeElement)) break;
    }
    await expect(page.getByRole("tabpanel", { name: "Rhythm" })).toBeFocused();
  });

  test("arrow keys, Home and End move the selection and the focus together, wrapping at the ends", async ({ page }) => {
    await open(page, "full");
    await expect(page.getByRole("tab")).toHaveCount(8);
    const at = async (name: string) => {
      await expect(tab(page, name)).toBeFocused();
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
      await expect(tab(page, name)).toHaveAttribute("tabindex", "0");
    };
    await tab(page, "Activity").focus();
    await page.keyboard.press("ArrowRight");
    await at("Rhythm");
    await expect(page.getByRole("tabpanel")).toContainText("Busiest hour");
    await page.keyboard.press("End");
    await at("Trophies");
    await page.keyboard.press("ArrowRight");
    await at("Activity");
    await page.keyboard.press("ArrowLeft");
    await at("Trophies");
    await page.keyboard.press("Home");
    await at("Activity");
    // Keys move focus, which the screen reader announces, so the live region stays quiet.
    await expect(live(page)).toHaveText("");
  });

  test("the previous and next buttons step through the cards and say where they are", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "full");
    await expect(page.getByRole("tab")).toHaveCount(8);
    // The live region is there from the start, empty and not hidden, so its first message is announced.
    await expect(live(page)).toHaveText("");
    await expect(live(page)).toHaveCSS("display", "block");
    await page.getByRole("button", { name: "Next card" }).click();
    await expect(tab(page, "Rhythm")).toHaveAttribute("aria-selected", "true");
    await expect(live(page)).toHaveText("Rhythm, 2 of 8");
    await page.getByRole("button", { name: "Previous card" }).click();
    await page.getByRole("button", { name: "Previous card" }).click();
    await expect(live(page)).toHaveText("Trophies, 8 of 8");
  });
});

test.describe("the Trophies tab", () => {
  const grid = (page: Page) => page.getByRole("region", { name: "Trophy tiles" });
  const tiles = (page: Page) => grid(page).getByRole("img");
  const filter = (page: Page, group: "Earned or not" | "Card", name: RegExp | string) =>
    page.getByRole("group", { name: group }).getByRole("button", { name });
  const shown = (page: Page) => page.getByText(/^\d+ shown$/);
  /** Two cards' trophies, in core's order (examples/trophies/README.md lists them the same way). */
  const ACTIVITY = ["full-tally", "every-month", "long-gate", "steady", "comeback", "weekends-off"];
  const PULL_REQUESTS = [
    "first-merge",
    "merge-train",
    "fast-lane",
    "second-pair-of-eyes",
    "thorough",
    "well-reviewed",
    "many-hands",
  ];
  const ids = (page: Page) =>
    tiles(page).evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src")?.match(/([\w-]+)\.svg(\?|$)/)?.[1]));
  const openTrophies = async (page: Page) => {
    await open(page, "full");
    await tab(page, "Trophies").click();
    await expect(tiles(page)).toHaveCount(37);
  };

  test("shows every trophy's tile, earned or not, as the run published it, with no errors", async ({ page }) => {
    const problems = watch(page);
    await openTrophies(page);
    await expect(filter(page, "Earned or not", "All 37")).toHaveAttribute("aria-pressed", "true");
    await expect(shown(page)).toHaveText("37 shown");
    await expect(shown(page)).toHaveAttribute("aria-live", "polite");
    const first = tiles(page).first();
    await expect(first).toHaveAttribute("src", /\/cards\/trophies\/full-tally\.svg\?v=[^"]+$/);
    // Asked for by the time the data file was made, as the page read it.
    const made = (await (await page.request.get("/full/tallied.json")).json()).generatedAt;
    expect(new URL((await first.getAttribute("src")) ?? "", page.url()).searchParams.get("v")).toBe(made);
    // The alt says what the trophy is and how it's earned, as the tile does, then its level.
    await expect(first).toHaveAccessibleName(
      /^Full Tally, a trophy on the Activity card: .+; levels .+\. (Level \d of 5|Not yet|Needs a setting)\.$/,
    );
    await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("Earned and Not yet split the tiles between them; a tile not yet earned is drawn in gray", async ({ page }) => {
    await openTrophies(page);
    const count = async (name: RegExp) =>
      Number(((await filter(page, "Earned or not", name).textContent()) ?? "").match(/\d+$/)?.[0]);
    const earned = await count(/^Earned \d+$/);
    const notYet = await count(/^Not yet \d+$/);
    expect([earned + notYet, earned > 0, notYet > 0]).toEqual([37, true, true]);
    await filter(page, "Earned or not", /^Earned \d+$/).click();
    await expect(tiles(page)).toHaveCount(earned);
    await expect(shown(page)).toHaveText(`${earned} shown`);
    await expect(tiles(page).first()).toHaveCSS("filter", "none");
    await filter(page, "Earned or not", /^Not yet \d+$/).click();
    await expect(tiles(page)).toHaveCount(notYet);
    await expect(tiles(page).first()).toHaveCSS("filter", /^grayscale\(0\.6\)$/);
    // Not faded: the tile's text keeps the contrast it's drawn with.
    await expect(tiles(page).first()).toHaveCSS("opacity", "1");
  });

  test("a card's filter shows exactly its trophies, and combines with Earned", async ({ page }) => {
    await openTrophies(page);
    await filter(page, "Card", "Activity").click();
    await expect(filter(page, "Card", "Activity")).toHaveAttribute("aria-pressed", "true");
    await expect(filter(page, "Card", "Every card")).toHaveAttribute("aria-pressed", "false");
    await expect(tiles(page)).toHaveCount(ACTIVITY.length);
    expect(await ids(page)).toEqual(ACTIVITY);
    // The small year earns some Pull requests trophies and not others, so Earned narrows that card's tiles.
    await filter(page, "Card", "Pull requests").click();
    await expect(tiles(page)).toHaveCount(PULL_REQUESTS.length);
    expect(await ids(page)).toEqual(PULL_REQUESTS);
    const earnedHere = await tiles(page).evaluateAll(
      (imgs) => imgs.filter((img) => !/(Not yet|Needs a setting)\.$/.test(img.getAttribute("alt") ?? "")).length,
    );
    expect(earnedHere > 0 && earnedHere < PULL_REQUESTS.length).toBe(true);
    await filter(page, "Earned or not", /^Earned \d+$/).click();
    await expect(tiles(page)).toHaveCount(earnedHere);
    expect((await ids(page)).every((id) => PULL_REQUESTS.includes(id ?? ""))).toBe(true);
    await filter(page, "Card", "Every card").click();
    await filter(page, "Earned or not", "All 37").click();
    await expect(tiles(page)).toHaveCount(37);
  });

  test("from the Trophies tab, Tab reaches the first filter, with no stop on the panel itself", async ({ page }) => {
    await openTrophies(page);
    await tab(page, "Trophies").focus();
    for (let presses = 0; presses < 4; presses++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).not.toBe("tabpanel");
      if (await filter(page, "Earned or not", "All 37").evaluate((el) => el === document.activeElement)) break;
    }
    await expect(filter(page, "Earned or not", "All 37")).toBeFocused();
  });

  test("Tab moves from the filters into the grid, and nothing runs past the window", async ({ page }) => {
    for (const width of [320, 390, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await openTrophies(page);
      await filter(page, "Card", "Projects").focus();
      await page.keyboard.press("Tab");
      await expect(grid(page)).toBeFocused();
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
    }
  });
});

test.describe("when there's nothing to show", () => {
  for (const [site, problem] of [
    ["no-data", "No tallied.json here yet."],
    ["older", "tallied.json is from an older version of Tallied."],
    ["broken", "tallied.json couldn't be read."],
  ] as const) {
    test(`${site}: the page's heading says what happened`, async ({ page }) => {
      await open(page, site);
      await expect(page.getByRole("alert").getByRole("heading", { level: 1 })).toHaveText(problem);
      await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
    });
  }
});

test.describe("layout", () => {
  for (const width of [320, 390, 768, 900, 1440]) {
    test(`at ${width}px no element runs past the window, and the card is drawn no wider than it is`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "full");
      await expect(card(page)).toBeVisible();
      const past = await page.evaluate(overflowing);
      expect(past).toEqual([]);
      const drawn = await card(page).evaluate((img: HTMLImageElement) => ({
        src: img.currentSrc,
        width: img.getBoundingClientRect().width,
        natural: img.naturalWidth,
      }));
      // Below the wide breakpoint (54rem, 864px) the narrow card; either way, never wider than it was drawn.
      // Asked for by the time the data file was made, so a new publish always shows the cards it drew.
      const src = new URL(drawn.src);
      expect(src.pathname.endsWith(width < 864 ? "/cards/activity-narrow.svg" : "/cards/activity.svg")).toBe(true);
      const made = (await (await page.request.get("/full/tallied.json")).json()).generatedAt;
      expect(src.searchParams.get("v")).toBe(made);
      expect(drawn.width).toBeLessThanOrEqual(Math.min(drawn.natural, width));
    });
  }

  test("the overflow check finds an element that runs past the window", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await open(page, "full");
    await page.evaluate(() => {
      const wide = document.querySelector("main dd");
      if (wide instanceof HTMLElement) wide.style.width = "2000px";
    });
    expect((await page.evaluate(overflowing)).some((name) => name.startsWith("dd"))).toBe(true);
  });
});

test.describe("light and dark", () => {
  for (const colorScheme of ["dark", "light"] as const) {
    test(`in ${colorScheme} mode the page takes that mode's colors`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await open(page, "full");
      const colors = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.setProperty("color", "var(--page)");
        document.body.append(probe);
        return { body: getComputedStyle(document.body).backgroundColor, page: getComputedStyle(probe).color };
      });
      expect(colors.body).toBe(colors.page);
      // Signal's page is near black in dark mode and near white in light.
      const [red = 0] = (colors.body.match(/\d+/g) ?? []).map(Number);
      expect(colorScheme === "dark" ? red < 40 : red > 220).toBe(true);
    });
  }
});

test.describe("the Card studio", () => {
  /** A choice in one of the studio's button groups (Layout, Card), as a button. */
  const choice = (page: Page, group: string, name: string) =>
    page.getByRole("group", { name: group, exact: true }).getByRole("button", { name, exact: true });
  /** A choice in one of the studio's toggle rows (Mode, Width, Language marks), a radio group. */
  const toggle = (page: Page, group: string, name: string) =>
    page.getByRole("radiogroup", { name: group, exact: true }).getByRole("radio", { name, exact: true });
  /** The Copy control's menu item, which copies the settings. */
  const copySettings = async (page: Page) => {
    await page.getByRole("button", { name: "More to copy" }).click();
    return page.getByRole("menuitem", { name: /^Copy settings/ });
  };
  /** The stage's card: the filmstrip's pictures have no alt text of their own, so they aren't images to a reader. */
  const drawnCard = (page: Page) => page.getByRole("main").getByRole("img");
  const presets = (page: Page) => page.getByRole("listbox", { name: "Presets", exact: true });
  /** The stage's message for a card it can't draw (the status line announces a shorter one). */
  const failure = (page: Page) =>
    page.getByText("This card couldn't be drawn here. The card your run publishes isn't affected.");

  test("draws the profile card from the site's data and card settings, with no console errors", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/full/dashboard/#studio");
    await expect(page.getByRole("link", { name: "Card studio" })).toHaveAttribute("aria-current", "page");
    await expect(drawnCard(page)).toHaveAttribute("alt", /^@octo-cat, past year: /, { timeout: 30_000 });
    // The look file's settings are where the choices start.
    await expect(choice(page, "Layout", "Signal")).toHaveAttribute("aria-pressed", "true");
    await expect(toggle(page, "Mode", "Auto")).toBeChecked();
    await expect(toggle(page, "Language marks", "Logos")).toBeChecked();
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Signal");
    await expect(page.getByText("Preset · 1 / 12")).toBeVisible();
    // The card at its real size, with its size beside it.
    await expect(page.getByText(/^In a profile README · shown (1:1|at \d+%)$/)).toBeVisible();
    const size = await drawnCard(page).evaluate(
      (img: HTMLImageElement) => `${img.getAttribute("width")} × ${img.getAttribute("height")}`,
    );
    await expect(page.getByText(size, { exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("draws again in another card, layout, preset and width", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const fonts: string[] = [];
    page.on("request", (request) => {
      if (/\/dashboard\/fonts\/[0-9a-f]{64}\.txt$/.test(request.url())) fonts.push(request.url());
    });
    await choice(page, "Card", "Activity").click();
    await choice(page, "Layout", "Ledger").click();
    // The wheel shows as many rows as fit, so a preset far from the chosen one is picked from All presets.
    await page.getByRole("button", { name: "All presets" }).click();
    await page
      .getByRole("dialog", { name: "All presets" })
      .getByRole("option", { name: /^Matrix/ })
      .click();
    await toggle(page, "Width", "Narrow").click();
    await expect(page.getByText("Activity · Ledger layout · Matrix · Auto · Narrow · Logos")).toBeVisible({
      timeout: 30_000,
    });
    await expect(drawnCard(page)).toHaveAttribute("alt", /^Activity, past year: /);
    await expect(drawnCard(page)).toHaveAttribute("width", "410");
    // Matrix's faces aren't Signal's, so drawing in it fetched fonts the first drawing didn't need.
    expect(fonts.length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("says so when a card can't be drawn, as when a font isn't the one Tallied ships", async ({ page }) => {
    const problems = watch(page);
    // Every font the studio fetches comes back with its first character changed, so its SHA-256 no longer matches.
    await page.route(/\/dashboard\/fonts\/[0-9a-f]{64}\.txt$/, async (route) => {
      const body = await (await route.fetch()).text();
      await route.fulfill({ body: (body.startsWith("A") ? "B" : "A") + body.slice(1), contentType: "text/plain" });
    });
    await page.goto("/full/dashboard/#studio");
    await expect(failure(page)).toBeVisible({ timeout: 30_000 });
    await expect(drawnCard(page)).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.includes("isn't the font Tallied ships"))).toBe(true);
    // The chosen name on the wheel, which takes its preset's face, stays in the page's face without it.
    const row = page.getByRole("listbox", { name: "Presets", exact: true }).getByRole("option", { selected: true });
    await expect(row).toHaveCount(1);
    expect(await row.evaluate((element) => getComputedStyle(element).fontFamily)).not.toContain("tallied preset");
  });

  test("names the page in its title, and moves focus to the heading of the page the reader opens", async ({ page }) => {
    await open(page, "full");
    await expect(page).toHaveTitle("Tallied");
    await page.getByRole("link", { name: "Card studio" }).click();
    await expect(page).toHaveTitle("Card studio · Tallied");
    await expect(page.getByRole("heading", { name: "Card studio" })).toBeFocused({ timeout: 30_000 });
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page).toHaveTitle("Tallied");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("fetches only the logos of the data file's languages, each once", async ({ page }) => {
    const problems = watch(page);
    const logos: string[] = [];
    page.on("request", (request) => {
      const name = /\/dashboard\/(logos\/[0-9a-f]{64}\.json)$/.exec(request.url())?.[1];
      if (name !== undefined) logos.push(name);
    });
    await page.goto("/full/dashboard/#studio");
    await expect(page.getByText(/ layout · .* · .* · (Wide|Narrow) · (Logos|Squares)$/)).toBeVisible({
      timeout: 30_000,
    });
    // The small year's only language is TypeScript.
    expect(logos).toEqual([`logos/${(LOGOS as Record<string, string>).TypeScript}.json`]);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("tries a logo again on the next pick after its fetch failed", async ({ page }) => {
    let failed = false;
    await page.route(/\/dashboard\/logos\/[0-9a-f]{64}\.json$/, async (route) => {
      if (failed) return route.fallback();
      failed = true;
      return route.fulfill({ status: 503, body: "" });
    });
    await page.goto("/full/dashboard/#studio");
    await expect(failure(page)).toBeVisible({ timeout: 30_000 });
    await choice(page, "Card", "Languages").click();
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/^Languages · /)).toBeVisible();
  });

  test("says so when a logo isn't the one Tallied ships", async ({ page }) => {
    const problems = watch(page);
    await page.route(/\/dashboard\/logos\/[0-9a-f]{64}\.json$/, async (route) => {
      const body = await (await route.fetch()).text();
      await route.fulfill({ body: body.replace("{", "{ "), contentType: "application/json" });
    });
    await page.goto("/full/dashboard/#studio");
    await expect(failure(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.includes("isn't the logo Tallied ships"))).toBe(true);
  });

  test("says so, rather than leaving a blank page, when the studio's script can't load", async ({ page }) => {
    await page.route(/\/dashboard\/studio\.js(\?.*)?$/, (route) => route.fulfill({ status: 404, body: "Not found" }));
    await page.goto("/full/dashboard/#studio");
    await expect(page.getByRole("heading", { name: "The Card studio couldn't be loaded." })).toBeVisible({
      timeout: 30_000,
    });
    // The rest of the page still works: the Overview opens from the header.
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
  });

  test("starts at the narrow card on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/full/dashboard/#studio");
    await expect(toggle(page, "Width", "Narrow")).toBeChecked();
    // A phone picks its preset from one button, which opens the same menu; the list is for roomy screens.
    await expect(page.getByRole("button", { name: "Preset: Signal" })).toBeVisible();
    await expect(presets(page)).toHaveCount(0);
    await expect(page.getByText(/^Narrow card · shown at \d+%$/)).toBeVisible();
    await expect(drawnCard(page)).toHaveAttribute("width", "410", { timeout: 30_000 });
  });

  test("nothing scrolls up and down inside the page, and on a wide screen nothing scrolls at all", async ({ page }) => {
    const scrollers = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("body *")].flatMap((el) => {
          const style = getComputedStyle(el);
          const x = /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1;
          const y = /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
          return x || y ? [`${el.tagName.toLowerCase()} ${x ? "x" : ""}${y ? "y" : ""}`] : [];
        }),
      );
    for (const [width, height, expected] of [
      [1440, 900, []],
      [320, 700, ["fieldset x", "fieldset x"]],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/full/dashboard/#studio");
      await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
      // The 320 px phone: the layouts and the filmstrip scroll sideways, and only sideways.
      await expect.poll(scrollers).toEqual([...expected]);
    }
  });

  test("keeps the layouts on one line on a narrow phone, and its card info inside the window", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const tops = await page
      .getByRole("group", { name: "Layout", exact: true })
      .getByRole("button")
      .evaluateAll((words) => words.map((word) => Math.round(word.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    // Picking the last one brings it into view.
    await choice(page, "Layout", "Ledger").click();
    await expect(choice(page, "Layout", "Ledger")).toBeInViewport({ ratio: 1 });
    // Another look: on a phone the line keeps to one row, and the info button says it isn't published yet.
    await page.getByRole("button", { name: "Preset: Signal" }).click();
    await page
      .getByRole("dialog", { name: "All presets" })
      .getByRole("option", { name: /^Ember/ })
      .click();
    // Its text also holds the parts kept for wider screens, hidden here.
    const line = page.getByText(/shown (1:1|at \d+%)/i).first();
    await expect(line).toBeVisible();
    expect((await line.boundingBox())?.height).toBeLessThan(24);
    await page.getByRole("button", { name: "About this card, not published yet" }).click();
    const panel = page.getByRole("dialog", { name: "About this card" });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box !== null && box.x >= 0 && box.x + box.width <= 320).toBe(true);
    expect(await page.evaluate(overflowing)).toEqual([]);
  });

  test("shows the card's file, alt text and snippet from the button beside its size, at either width", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const about = page.getByRole("button", { name: /^About this card/ });
    const panel = page.getByRole("dialog", { name: "About this card" });
    for (const [width, file] of [
      ["Wide", "profile.svg"],
      ["Narrow", "profile-narrow.svg"],
    ] as const) {
      await toggle(page, "Width", width).click();
      await expect(page.getByText(/· shown (1:1|at \d+%)$/)).toBeVisible();
      await about.click();
      await expect(panel.getByRole("term")).toHaveText(["Look", "File", "Alt text", "Snippet"]);
      const details = panel.getByRole("definition");
      await expect(details.nth(0)).toContainText("Signal layout · Signal · Auto · Logos");
      await expect(details.nth(0)).toContainText("Published");
      await expect(details.nth(1)).toHaveText(file);
      await expect(details.nth(2)).toHaveText((await drawnCard(page).getAttribute("alt")) ?? "");
      await expect(details.nth(3)).toContainText(`/${file}" alt="@octo-cat, past year: `);
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(about).toBeFocused();
    }
    // Tab from it goes on to the next control in the page's order, past the toggles' pills that aren't tab stops:
    // with Dark chosen, Mode's one stop is Dark.
    await toggle(page, "Mode", "Dark").click();
    await about.click();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(toggle(page, "Mode", "Dark")).toBeFocused();
    await expect(panel).toHaveCount(0);
    await toggle(page, "Mode", "Auto").click();
    // Another look isn't the one the snippet's image is drawn in: the stage and the popover say so.
    await page.getByRole("button", { name: "Next preset" }).click();
    await expect(page.getByText("· not published yet")).toBeVisible();
    await expect(about).toHaveAccessibleName("About this card, not published yet");
    await about.click();
    await expect(panel.getByRole("definition").nth(0)).toContainText(
      "Not published yet. The snippet's image is drawn in tallied.yml's look (Signal layout · Signal · Auto · Logos)",
    );
  });

  test("sets the chosen preset's name on the wheel in that preset's own display face", async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const chosen = () => presets(page).getByRole("option", { selected: true });
    const family = () => chosen().evaluate((row) => getComputedStyle(row).fontFamily);
    await expect.poll(family).toContain("tallied preset signal");
    await page.getByRole("button", { name: "Next preset" }).click();
    await expect.poll(family).toMatch(/^"tallied preset (?!signal)/);
    // The others stay in the page's display face.
    const other = presets(page).getByRole("option", { selected: false }).first();
    expect(await other.evaluate((row) => getComputedStyle(row).fontFamily)).not.toContain("tallied preset");
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("steps through the presets with the arrows and the keys, going round, and the glow follows", async ({
    page,
  }) => {
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const glow = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--stage-accent"));
    const signalGlow = await glow();
    expect(signalGlow).not.toBe("");
    await page.getByRole("button", { name: "Next preset" }).click();
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Bubblegum");
    await expect(page.getByText("Preset · 2 / 12")).toBeVisible();
    await expect.poll(glow).not.toBe(signalGlow);
    await page.getByRole("button", { name: "Previous preset" }).click();
    await page.getByRole("button", { name: "Previous preset" }).click();
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Synthwave");
    await presets(page).focus();
    await page.keyboard.press("ArrowDown");
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Signal");
    await page.keyboard.press("End");
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Synthwave");
    await expect(page.getByText(/ · Synthwave · Auto · /)).toBeVisible({ timeout: 30_000 });
    // Leaving the studio gives the page back its own glow.
    await page.getByRole("link", { name: "Overview" }).click();
    await expect.poll(glow).toBe("");
  });

  test("turns the preset wheel by scrolling over it, a preset per step, going round, without scrolling the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    await presets(page).hover();
    // Two steps' worth down from Signal, then three up, going round past it to Synthwave.
    const step = TOKENS.dashboard["preset-wheel-step"].$value.value;
    await page.mouse.wheel(0, 2 * step);
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Deep sea");
    await page.mouse.wheel(0, -3 * step);
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Synthwave");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("fits a desktop window with no page scroll, even for the tallest card", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#studio");
    for (const name of ["Profile", "Public and private", "Activity"]) {
      await choice(page, "Card", name).click();
      await expect(page.getByText(new RegExp(`^${name} · `))).toHaveCount(1, { timeout: 30_000 });
      expect([name, await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)]).toEqual([
        name,
        0,
      ]);
    }
  });

  test("finds a preset in All presets by name or face, picks it by keys or a click, and closes", async ({ page }) => {
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const opener = page.getByRole("button", { name: "All presets" });
    const menu = page.getByRole("dialog", { name: "All presets" });
    const search = menu.getByRole("combobox", { name: "Search presets" });
    const chosen = () => presets(page).getByRole("option", { selected: true });
    await opener.click();
    await expect(search).toBeFocused();
    await expect(menu.getByRole("option")).toHaveCount(12);
    await expect(menu.getByRole("status")).toHaveText("12 presets");
    // By name, then Enter: the menu closes and focus goes back to its button.
    await search.fill("deep");
    await expect(menu.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(menu).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(chosen()).toHaveText("Deep sea");
    // By a face only one preset uses, and the arrows: the second match from the top.
    await opener.click();
    await search.fill("fredoka");
    await expect(menu.getByRole("option")).toHaveCount(1);
    await expect(menu.getByRole("option")).toContainText("Bubblegum");
    await search.fill("");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(chosen()).toHaveText("Bubblegum");
    // A click on a row picks it.
    await opener.click();
    await menu.getByRole("option", { name: /^Ember/ }).click();
    await expect(menu).toHaveCount(0);
    await expect(chosen()).toHaveText("Ember");
    // Nothing matching is said, outside the list; Escape closes.
    await opener.click();
    await search.fill("no such preset");
    await expect(menu.getByRole("status")).toHaveText("No preset matches.");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(opener).toBeFocused();
    // A click outside closes it, and so does Tab out of it, so focus never sits behind it.
    await opener.click();
    await expect(search).toBeFocused();
    // Radix starts listening for a click outside a moment after the menu opens, sooner than a person could click.
    await expect(async () => {
      await page.mouse.click(5, 5);
      await expect(menu).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await opener.click();
    await expect(search).toBeFocused();
    // The search field drives the list, so Tab leaves the menu, which closes behind it.
    await page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Previous preset" })).toBeFocused();
    // Shift+Tab from the search field goes back to the button that opened it.
    await opener.click();
    await expect(search).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(opener).toBeFocused();
  });

  test("copies the card's README line, and the settings once the look differs from the published one", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    // The look is tallied.yml's, so there are no settings to copy yet.
    await expect(await copySettings(page)).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Copy snippet" }).click();
    await expect(page.getByText("Copied the snippet", { exact: true })).toBeVisible();
    const alt = await drawnCard(page).getAttribute("alt");
    expect(await clipboard()).toBe(
      `<img src="${new URL("/full/cards/profile.svg", page.url()).href}" alt="${alt}" dir="auto">`,
    );
    // The narrow card's line is its own -narrow.svg, as the site publishes it.
    await toggle(page, "Width", "Narrow").click();
    await expect(drawnCard(page)).toHaveAttribute("width", "410", { timeout: 30_000 });
    await page.getByRole("button", { name: "Copy snippet" }).click();
    await expect(page.getByRole("textbox", { name: "The snippet" })).toHaveValue(/-narrow\.svg/);
    expect(await clipboard()).toContain(`src="${new URL("/full/cards/profile-narrow.svg", page.url()).href}"`);
    await choice(page, "Layout", "Ledger").click();
    await toggle(page, "Mode", "Dark").click();
    await toggle(page, "Language marks", "Squares").click();
    await (await copySettings(page)).click();
    await expect(page.getByText("Copied the settings", { exact: true })).toBeVisible();
    // Only the lines, to go under tallied.yml's cards: line, and the toast shows exactly what was copied.
    expect(await clipboard()).toBe("  layout: ledger\n  mode: dark\n  languageMarks: square");
    const shown = page.getByRole("textbox", { name: "The settings" });
    await expect(shown).toHaveValue(await clipboard());
    // The toast comes in with motion, and closes by its own button.
    const toast = page.getByRole("region", { name: /^Notifications/ }).getByRole("listitem");
    expect(await toast.evaluate((element) => getComputedStyle(element).animationName)).toBe("toast-in");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(shown).toHaveCount(0);
  });

  test("says so when the browser has no clipboard here at all", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Copy snippet" }).click();
    // In the toast (Radix also writes it, for a moment, where a screen reader announces it).
    await expect(
      page
        .getByRole("region", { name: /^Notifications/ })
        .getByText("Your browser didn't allow copying: copy it from here"),
    ).toBeVisible();
    // The text is selected, ready to copy by hand.
    const text = page.getByRole("textbox", { name: "The snippet" });
    await expect(text).toBeFocused();
    expect(await text.evaluate((t: HTMLTextAreaElement) => t.selectionEnd - t.selectionStart)).toBeGreaterThan(0);
  });

  test("says so when the browser doesn't allow copying", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")) },
      });
    });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Copy snippet" }).click();
    // In the toast (Radix also writes it, for a moment, where a screen reader announces it).
    await expect(
      page
        .getByRole("region", { name: /^Notifications/ })
        .getByText("Your browser didn't allow copying: copy it from here"),
    ).toBeVisible();
    // The text is selected, ready to copy by hand.
    const text = page.getByRole("textbox", { name: "The snippet" });
    await expect(text).toBeFocused();
    expect(await text.evaluate((t: HTMLTextAreaElement) => t.selectionEnd - t.selectionStart)).toBeGreaterThan(0);
  });

  test("stepping quickly through the presets draws only where it stops, and Copy waits for that card", async ({
    page,
  }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      const make = URL.createObjectURL.bind(URL);
      (window as unknown as { drawings: number }).drawings = 0;
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        if (blob instanceof Blob && blob.type === "image/svg+xml")
          (window as unknown as { drawings: number }).drawings++;
        return make(blob);
      };
    });
    const drawings = () => page.evaluate(() => (window as unknown as { drawings: number }).drawings);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#studio");
    const strip = page.getByRole("group", { name: "Card", exact: true });
    await expect(strip.locator("img")).toHaveCount(8, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    const before = await drawings();
    // Fonts arrive slowly, so the stage is still drawing while the choices come.
    await page.route(/\/dashboard\/fonts\/[0-9a-f]{64}\.txt$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    const next = page.getByRole("button", { name: "Next preset" });
    for (let i = 0; i < 4; i++) await next.click();
    await expect(page.getByRole("button", { name: "Copy snippet" })).toBeDisabled();
    await expect(presets(page).getByRole("option", { selected: true })).toHaveText("Forest");
    await expect(page.getByText(/^Profile · Signal layout · Forest · /)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Copy snippet" })).toBeEnabled();
    await expect(strip.locator("img")).toHaveCount(8, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    // The stage drew the first choice it had started on and the last, not the two between; then the 8 pictures.
    expect(await drawings()).toBeLessThanOrEqual(before + 2 + 8);
    expect(problems).toEqual([]);
  });

  test("a filmstrip picture that can't be drawn leaves its frame empty, and the rest are drawn", async ({ page }) => {
    const problems = watch(page);
    // The third drawing, a filmstrip picture (the stage's card is the first), fails.
    await page.addInitScript(() => {
      const make = URL.createObjectURL.bind(URL);
      let count = 0;
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        if (blob instanceof Blob && blob.type === "image/svg+xml" && ++count === 3) throw new Error("test: no picture");
        return make(blob);
      };
    });
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const strip = page.getByRole("group", { name: "Card", exact: true });
    await expect(strip.getByRole("button")).toHaveCount(8);
    await expect(strip.locator("img")).toHaveCount(7, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    // Only the failure itself is logged, and the page keeps working.
    expect(problems.length).toBe(1);
    expect(problems[0]).toContain("test: no picture");
    await choice(page, "Card", "Rhythm").click();
    await expect(drawnCard(page)).toHaveAttribute("alt", /^Rhythm, past year: /, { timeout: 30_000 });
  });

  test("shows every card the run draws in the filmstrip, drawn again only when the look changes", async ({ page }) => {
    const problems = watch(page);
    // Every card the studio draws becomes one image URL, so counting them counts drawings, a cancelled one included.
    await page.addInitScript(() => {
      const make = URL.createObjectURL.bind(URL);
      (window as unknown as { drawings: number }).drawings = 0;
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        if (blob instanceof Blob && blob.type === "image/svg+xml")
          (window as unknown as { drawings: number }).drawings++;
        return make(blob);
      };
    });
    const drawings = () => page.evaluate(() => (window as unknown as { drawings: number }).drawings);
    await page.goto("/full/dashboard/#studio");
    const strip = page.getByRole("group", { name: "Card", exact: true });
    await expect(strip.getByRole("button")).toHaveCount(8);
    await expect(choice(page, "Card", "Profile")).toHaveAttribute("aria-pressed", "true");
    // Each card's picture arrives once the stage has settled.
    await expect(strip.locator("img")).toHaveCount(8, { timeout: 30_000 });
    const pictures = () => strip.locator("img").evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).src));
    const first = await pictures();
    // Another card on the stage, or another width, is the same look: the filmstrip isn't drawn again.
    await choice(page, "Card", "Rhythm").click();
    await expect(drawnCard(page)).toHaveAttribute("alt", /^Rhythm, past year: /, { timeout: 30_000 });
    await expect(choice(page, "Card", "Rhythm")).toHaveAttribute("aria-pressed", "true");
    await toggle(page, "Width", "Narrow").click();
    await expect(drawnCard(page)).toHaveAttribute("width", "410", { timeout: 30_000 });
    expect(await pictures()).toEqual(first);
    // Another preset is another look: every picture is drawn again.
    await page.getByRole("button", { name: "Next preset" }).click();
    await expect
      .poll(async () => (await pictures()).filter((src, i) => src !== first[i]).length, { timeout: 30_000 })
      .toBe(8);
    await page.waitForLoadState("networkidle");
    // The stage and 8 pictures, the stage twice more (Rhythm, then narrow), then the stage and 8 for the new preset:
    // no picture was drawn for the card or the width.
    expect(await drawings()).toBe(1 + 8 + 1 + 1 + 1 + 8);
    expect(problems).toEqual([]);
  });

  test("nothing runs past the window, with the preset menu shut or open", async ({ page }) => {
    for (const width of [320, 390, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/full/dashboard/#studio");
      await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
      await page.getByRole("button", { name: /^(All presets|Preset: )/ }).click();
      await expect(page.getByRole("dialog", { name: "All presets" })).toBeVisible();
      expect([width, "menu", await page.evaluate(overflowing)]).toEqual([width, "menu", []]);
      // The next width opens the same address, which isn't a new page, so the menu is shut here.
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "All presets" })).toHaveCount(0);
    }
  });

  test("starts on CRT warp, draws each background from the header's menu on either page, keeps the pick, and gives the glow back", async ({
    page,
  }) => {
    // CI draws WebGL without a graphics chip, slowly: a smaller window, and more time.
    test.slow();
    await page.setViewportSize({ width: 800, height: 600 });
    const problems = watch(page);
    await page.goto("/full/dashboard/#studio");
    await expect(drawnCard(page)).toBeVisible({ timeout: 30_000 });
    const menu = page.getByRole("button", { name: /^Background: / });
    const glow = () => page.evaluate(() => getComputedStyle(document.querySelector(".stage-glow") as Element).display);
    // The tests start with the glow picked (playwright.config.ts); a browser with no pick gets CRT warp.
    await expect(menu).toHaveAccessibleName("Background: Glow (still)");
    await expect(page.locator("canvas")).toHaveCount(0);
    await page.evaluate(() => localStorage.removeItem("tallied.backdrop"));
    await page.reload();
    await expect(menu).toHaveAccessibleName("Background: CRT warp");
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect.poll(glow).toBe("none");
    for (const name of ["Shape waves", "CRT warp", "Pixel blast", "Faulty terminal"]) {
      await menu.click();
      await page.getByRole("menuitemradio", { name }).click();
      // The menu fades out before it's gone.
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(menu).toHaveAccessibleName(`Background: ${name}`);
      await expect(page.locator("canvas")).toHaveCount(1);
      await expect.poll(glow).toBe("none");
    }
    // The Overview has it too, and a new visit keeps it.
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.locator("canvas")).toHaveCount(1);
    await page.reload();
    await expect(menu).toHaveAccessibleName("Background: Faulty terminal");
    await expect(page.locator("canvas")).toHaveCount(1);
    // The menu works by keys alone: Escape shuts it, and the still glow comes back by Enter, the arrows and Enter.
    await menu.click();
    await expect(page.getByRole("menuitemradio", { name: "Faulty terminal" })).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Home");
    await expect(page.getByRole("menuitemradio", { name: "Glow (still)" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveAccessibleName("Background: Glow (still)");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect.poll(glow).not.toBe("none");
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test("where the browser can't draw WebGL2, the default background leaves the glow in place", async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.removeItem("tallied.backdrop");
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === "webgl2" ? null : (get as (...args: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof get;
    });
    await page.goto("/full/dashboard/");
    await expect(page.getByRole("button", { name: /^Background: / })).toHaveAccessibleName("Background: CRT warp");
    // The layer would load by now; it draws nothing and hides nothing.
    await page.waitForLoadState("networkidle");
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.dataset.backdrop)).toBeUndefined();
    expect(
      await page.evaluate(() => getComputedStyle(document.querySelector(".stage-glow") as Element).display),
    ).not.toBe("none");
    expect(problems).toEqual([]);
  });

  test("with reduced motion, every background holds still, even under a moving pointer", async ({ page }) => {
    // CI draws WebGL without a graphics chip, slowly: a smaller window, and more time.
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 800, height: 600 });
    await page.goto("/full/dashboard/");
    const menu = page.getByRole("button", { name: /^Background: / });
    for (const name of ["Shape waves", "CRT warp", "Pixel blast", "Faulty terminal"]) {
      await menu.click();
      await page.getByRole("menuitemradio", { name }).click();
      await expect(page.getByRole("menu")).toHaveCount(0);
      const canvas = page.locator("canvas");
      await expect(canvas).toHaveCount(1);
      // What the window shows with the canvas hidden: its still frame must differ from that, so the test checks a drawing.
      const shot = () => page.screenshot();
      await canvas.evaluate((element: HTMLElement) => {
        element.style.visibility = "hidden";
      });
      const bare = await shot();
      await canvas.evaluate((element: HTMLElement) => {
        element.style.visibility = "";
      });
      // Wait until it has drawn: two shots in a row the same, and not the bare window.
      let first = await shot();
      await expect
        .poll(async () => {
          const next = await shot();
          const drawn = next.equals(first) && !next.equals(bare);
          first = next;
          return drawn;
        })
        .toBe(true);
      // Then move the pointer across it, and give it the time it would take to move.
      for (const [x, y] of [
        [200, 300],
        [600, 500],
        [700, 150],
      ] as const)
        await page.mouse.move(x, y, { steps: 5 });
      await page.waitForTimeout(800);
      expect([name, (await shot()).equals(first)]).toEqual([name, true]);
    }
  });

  test("the Theme menu puts the page in light or dark over the system's, keeps it, and gives it back", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/full/dashboard/");
    const menu = page.getByRole("button", { name: /^Theme: / });
    const pageColor = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await expect(menu).toHaveAccessibleName("Theme: System");
    const dark = await pageColor();
    await menu.click();
    await page.getByRole("menuitemradio", { name: "Light" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(menu).toHaveAccessibleName("Theme: Light");
    await expect.poll(pageColor).not.toBe(dark);
    const light = await pageColor();
    await page.reload();
    await expect(menu).toHaveAccessibleName("Theme: Light");
    expect(await pageColor()).toBe(light);
    // Dark wins over a light system too.
    await page.emulateMedia({ colorScheme: "light" });
    await menu.click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect.poll(pageColor).toBe(dark);
    await menu.click();
    await page.getByRole("menuitemradio", { name: "System" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect.poll(pageColor).toBe(light);
  });

  test("says the card settings aren't published yet on a site whose run didn't publish them", async ({ page }) => {
    await page.goto("/no-snippet/dashboard/#studio");
    await expect(page.getByRole("heading", { name: "The card settings aren't published yet." })).toBeVisible();
  });

  test("asks for every script once, each by the same build version", async ({ page }) => {
    const scripts: URL[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(new URL(request.url()));
    });
    await open(page, "full");
    await page.getByRole("link", { name: "Card studio" }).click();
    await expect(page.getByText(/ layout · .* · .* · (Wide|Narrow) · (Logos|Squares)$/)).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const names = scripts.map((url) => url.pathname.split("/").at(-1));
    expect(names).toEqual(expect.arrayContaining(["app.js", "shared.js", "studio.js", "settings.js"]));
    // None fetched twice, and none without the version, which is one for the whole build.
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(scripts.map((url) => url.searchParams.get("v")))).toEqual(
      new Set([expect.stringMatching(/^[0-9a-f]{12}$/)]),
    );
  });

  test("leaves the Overview's script without the card renderer until the studio opens", async ({ page }) => {
    const scripts: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname.split("/").at(-1) ?? "");
    });
    await open(page, "full");
    expect(scripts.sort()).toEqual(["app.js", "shared.js"]);
    await page.getByRole("link", { name: "Card studio" }).click();
    // The studio's own line under its pickers, shown once it has drawn a card (the Overview has card images too).
    await expect(page.getByText(/ layout · .* · .* · (Wide|Narrow) · (Logos|Squares)$/)).toBeVisible({
      timeout: 30_000,
    });
    expect(scripts).toContain("studio.js");
  });
});

/** Review and save's tab of tallied.yml's lines, which the changed lines are on. */
const linesTab = (page: Page) => page.getByRole("tab", { name: "Lines of tallied.yml" });
const section = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });
/** Settings' sections, in the order its list shows them. */
const SECTIONS = [
  "Sources",
  "Privacy",
  "Names and reviews",
  "Groups",
  "Languages",
  "Cards",
  "Schedule",
  "Advanced",
  "What strangers see",
] as const;
const draftStatus = (page: Page) => page.getByRole("status").filter({ hasText: "Draft" });
const zoneButton = (page: Page, zone: string) => page.getByRole("button", { name: `Time zone: ${zone}` });

/** The owner's tallied.yml, as GitHub gives it once they've signed in: a comment, a time zone and two paths. */
const TALLIED_YML = `# My Tallied settings.
schemaVersion: ${SCHEMA_VERSION}
timezone: America/New_York
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
exclude: [docs/**, "*.snap"]
`;
// Made up, and built at run time so no secret scanner mistakes it for a real token.
const TOKEN = `ghu_${"Test".repeat(8)}`;
const GITHUB_IO = "https://octo-cat.github.io/stats";

/** How the mocked GitHub answers: a status (or one decided per request), a body, and something to wait for first. */
interface GitHubAnswer {
  readonly status?: number | (() => number);
  readonly body?: string;
  readonly wait?: Promise<void>;
  /** tallied.yml as Save reads it again from the default branch, when someone changed it there since. */
  readonly changedOnGitHub?: string;
  /** A status one of Save's steps answers instead, by its method and path ("PUT /contents/tallied.yml"). */
  readonly saveFails?: { readonly at: string; readonly status: number };
  /** Something one of Save's steps waits for before it answers, by its method and path. */
  readonly saveWaits?: { readonly at: string; readonly wait: Promise<void> };
  /** How the approving run answers each time it's asked about, in turn (the last one repeats); success by default. */
  readonly runs?: readonly { readonly status: string; readonly conclusion: string | null }[];
  /**
   * The GitHub accounts a login lookup finds, by login, with their type, or the status GitHub answers instead; any other
   * login isn't found.
   */
  readonly accounts?: Readonly<Record<string, "User" | "Organization" | number>>;
  /** Something every login lookup waits for before it answers. */
  readonly accountWait?: Promise<void>;
}

/** A login lookup Names and reviews made: the login, and whether it came with the sign-in token. */
interface AccountCall {
  readonly login: string;
  readonly auth: string | undefined;
}

// The default branch's commit, as the mocked GitHub gives it.
const COMMIT = "c0ffee".padEnd(40, "0");

/** A request Save made to GitHub: its method, its path under the repo, and its JSON body. */
interface SaveCall {
  readonly method: string;
  readonly path: string;
  readonly body: Record<string, unknown> | undefined;
}

/**
 * Serves the full site at its github.io address, where the dashboard knows its repo, with GitHub's API answering
 * tallied.yml for the token only. Returns what GitHub was asked.
 */
async function onGithubIo(page: Page | BrowserContext, answer: GitHubAnswer = {}) {
  const asked: { auth: string | undefined }[] = [];
  const saves: SaveCall[] = [];
  const lookups: AccountCall[] = [];
  let runAsks = 0;
  // Hold still, as the other tests' storage does on the local address.
  await page.addInitScript(() => {
    if (location.hostname === "octo-cat.github.io") localStorage.setItem("tallied.backdrop", "glow");
  });
  await page.route(`${GITHUB_IO}/**`, async (route) => {
    const local = route.request().url().replace(GITHUB_IO, "http://127.0.0.1:4174/full");
    await route.fulfill({ response: await route.fetch({ url: local }) });
  });
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const repo = "https://api.github.com/repos/octo-cat/stats";
    // Save's requests: read the repo and tallied.yml again, then a branch, a commit and a pull request.
    const isRead = request.method() === "GET" && request.url() === `${repo}/contents/tallied.yml`;
    if (!isRead && request.url().startsWith(repo)) {
      if (request.headers().authorization !== `Bearer ${TOKEN}`) return route.fulfill({ status: 401, body: "" });
      const path = request.url().slice(repo.length);
      const body = request.postData();
      saves.push({ method: request.method(), path, body: body === null ? undefined : JSON.parse(body) });
      const key = `${request.method()} ${path}`;
      if (answer.saveWaits !== undefined && key === answer.saveWaits.at) await answer.saveWaits.wait;
      if (answer.saveFails !== undefined && key === answer.saveFails.at) {
        return route.fulfill({ status: answer.saveFails.status, body: "" });
      }
      const file = answer.changedOnGitHub ?? answer.body ?? TALLIED_YML;
      const answers: Record<string, unknown> = {
        "GET ": { default_branch: "main" },
        "GET /git/ref/heads/main": { object: { sha: COMMIT } },
        [`GET /contents/tallied.yml?ref=${COMMIT}`]: { sha: "filesha", content: Buffer.from(file).toString("base64") },
        "POST /git/refs": {},
        "PUT /contents/tallied.yml": {},
        "POST /pulls": { html_url: "https://github.com/octo-cat/stats/pull/7" },
        // Approve and run's: start the workflow, then follow the run it started.
        "POST /actions/workflows/tallied.yml/dispatches": {
          workflow_run_id: 4242,
          run_url: `${repo}/actions/runs/4242`,
          html_url: "https://github.com/octo-cat/stats/actions/runs/4242",
        },
      };
      // Each ask about the run takes the next answer in turn.
      if (key === "GET /actions/runs/4242") {
        const runs = answer.runs ?? [{ status: "completed", conclusion: "success" }];
        return route.fulfill({ json: runs[Math.min(runAsks++, runs.length - 1)] });
      }
      if (request.method() === "DELETE" && path.startsWith("/git/refs/heads/tallied-settings-")) {
        return route.fulfill({ status: 204, body: "" });
      }
      return key in answers
        ? route.fulfill({ status: key.startsWith("GET") ? 200 : 201, json: answers[key] })
        : route.fulfill({ status: 404, body: "" });
    }
    // Names and reviews' login lookups: found by the test's accounts, else not.
    const users = "https://api.github.com/users/";
    if (request.url().startsWith(users)) {
      const login = decodeURIComponent(request.url().slice(users.length));
      lookups.push({ login, auth: request.headers().authorization });
      await answer.accountWait;
      const type = answer.accounts?.[login];
      if (typeof type === "number") return route.fulfill({ status: type, body: "" });
      return type === undefined
        ? route.fulfill({ status: 404, json: { message: "Not Found" } })
        : route.fulfill({ json: { login, type } });
    }
    asked.push({ auth: request.headers().authorization });
    if (request.url() !== `${repo}/contents/tallied.yml`) {
      return route.fulfill({ status: 404, body: "" });
    }
    if (request.headers().authorization !== `Bearer ${TOKEN}`) return route.fulfill({ status: 401, body: "" });
    await answer.wait;
    const status = typeof answer.status === "function" ? answer.status() : (answer.status ?? 200);
    return route.fulfill({ status, body: answer.body ?? TALLIED_YML });
  });
  // Save's requests ride along, unlisted, so a test comparing the reads alone still sees only those.
  Object.defineProperty(asked, "saves", { value: saves, enumerable: false });
  Object.defineProperty(asked, "lookups", { value: lookups, enumerable: false });
  return asked as typeof asked & { readonly saves: SaveCall[]; readonly lookups: AccountCall[] };
}

// The one-time code of a sign-in the tab started, as Sign in makes it (sign-in.ts).
const NONCE = "N0nce".repeat(9).slice(0, 43);

/** Where the Worker sends the browser back: the dashboard, with the token, its expiry and the nonce in the fragment. */
const fromWorker = () =>
  `${GITHUB_IO}/dashboard/#${new URLSearchParams({ "tallied-token": TOKEN, expires: String(Date.now() + 3600_000), nonce: NONCE })}`;

/** Has the tab keep the nonce when the Worker sends it back, as Sign in keeps it before leaving for the Worker. */
async function started(target: Page | BrowserContext) {
  await target.addInitScript((nonce) => {
    try {
      if (location.hash.includes("tallied-token")) sessionStorage.setItem("tallied.sign-in", nonce);
    } catch {
      // Blocked storage: nothing kept, as Sign in couldn't have kept it either.
    }
  }, NONCE);
}

/** Signs in as the Worker would leave it: back at the dashboard with the token in the address's fragment. */
async function signIn(page: Page, answer: GitHubAnswer = {}) {
  const asked = await onGithubIo(page, answer);
  await started(page);
  await page.goto(fromWorker());
  return asked;
}

test.describe("Settings", () => {
  // A test can end while the fake github.io site is still fetching a file for the page; letting the routes go first
  // keeps a half-answered request from failing the test that's over.
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("shows what the site publishes, read-only, and says what it doesn't publish", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/full/dashboard/#settings");
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(page).toHaveTitle("Settings · Tallied");
    await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(page.getByText("secret: TALLIED_SOURCE_1")).toBeVisible();
    // Repos you don't own and lines in shared commits aren't in tallied.json.
    const shown = (name: string) => page.getByRole("region", { name }).getByText("Not published", { exact: true });
    await expect(shown("Sources")).toHaveCount(2);
    // Nothing a visitor brings can change it: no file to open or paste, no control to change.
    await expect(page.getByRole("button", { name: /tallied\.yml/ })).toHaveCount(0);
    await expect(page.locator("input[type=file], textarea")).toHaveCount(0);
    await expect(page.getByRole("switch")).toHaveCount(0);
    await section(page, "Schedule").click();
    await expect(page.getByText("UTC (not set)")).toBeVisible();
    // The hour isn't in tallied.json either.
    await expect(shown("Schedule")).toHaveCount(1);
    await section(page, "Advanced").click();
    await expect(shown("Advanced")).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test("offers Sign in where the run published a sign-in Worker, sending the browser to its /login", async ({
    page,
  }) => {
    await onGithubIo(page);
    const left: string[] = [];
    await page.route("https://tallied-sign-in.octo-cat.workers.dev/**", (route) => {
      left.push(route.request().url());
      return route.fulfill({ contentType: "text/plain", body: "the Worker" });
    });
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await page.getByRole("button", { name: "Sign in to edit" }).click();
    await expect(page.getByText("the Worker")).toBeVisible();
    // It went with a new nonce, which the tab kept for the Worker's answer.
    const login = new URL(left[0] ?? "");
    expect(login.origin + login.pathname).toBe("https://tallied-sign-in.octo-cat.workers.dev/login");
    expect(login.searchParams.get("nonce")).toMatch(/^[\w-]{43}$/);
    await page.goBack();
    expect(await page.evaluate(() => sessionStorage.getItem("tallied.sign-in"))).toBe(login.searchParams.get("nonce"));
    // The no-snippet site publishes the empty sign-in file of a site without sign-in.
    const read = page.waitForResponse(/\/no-snippet\/dashboard\/sign-in\.json$/);
    await page.goto("/no-snippet/dashboard/#settings");
    await read;
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in to edit" })).toHaveCount(0);
  });

  test("signs in from the address, clears the token from it, and opens the real tallied.yml as a draft", async ({
    page,
  }) => {
    const problems = watch(page);
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    // The token left the address at once, and the page opened Settings.
    expect(page.url()).toBe(`${GITHUB_IO}/dashboard/#settings`);
    // It was replaced, not added: going back never shows it.
    await page.goBack();
    expect(page.url()).not.toContain("tallied-token");
    await page.goForward();
    expect(asked).toEqual([{ auth: `Bearer ${TOKEN}` }]);
    // Signing in and opening the draft write nothing to the repo.
    expect(asked.saves).toEqual([]);
    await section(page, "Advanced").click();
    await expect(page.getByLabel("Excluded path 1", { exact: true })).toHaveValue("docs/**");
    // A reload keeps the sign-in in this tab; Sign out forgets it.
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(page.getByRole("button", { name: "Sign in to edit" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    expect(problems).toEqual([]);
  });

  test("never takes a sign-in into a framed page", async ({ page }) => {
    await onGithubIo(page);
    // A sign-in this tab started, so being framed is the only reason it isn't taken.
    await started(page);
    await page.route(`${GITHUB_IO}/frame.html`, (route) =>
      route.fulfill({ contentType: "text/html", body: `<iframe src="${fromWorker()}"></iframe>` }),
    );
    await page.goto(`${GITHUB_IO}/frame.html`);
    const framed = page.frameLocator("iframe");
    await expect(framed.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(framed.getByRole("status")).toHaveText("Published settings · read-only");
    expect(await page.evaluate(() => sessionStorage.getItem("tallied.session"))).toBeNull();
  });

  test("never takes a sign-in into a page another page opened", async ({ page, context }) => {
    // On the whole context, so the page it opens is served the same way.
    await onGithubIo(context);
    await started(context);
    await page.goto(`${GITHUB_IO}/dashboard/`);
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      page.evaluate((href) => void window.open(href), fromWorker()),
    ]);
    await expect(popup.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(popup.getByRole("status")).toHaveText("Published settings · read-only");
    expect(popup.url()).not.toContain("tallied-token");
    expect(await popup.evaluate(() => sessionStorage.getItem("tallied.session"))).toBeNull();
  });

  test("still starts where the browser blocks storage, and Sign in says why it can't sign in there", async ({
    page,
  }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      });
    });
    const left: string[] = [];
    await page.route("https://tallied-sign-in.octo-cat.workers.dev/**", (route) => {
      left.push(route.request().url());
      return route.fulfill({ body: "" });
    });
    await signIn(page);
    // No nonce could be kept, so the token isn't taken.
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await page.getByRole("button", { name: "Sign in to edit" }).click();
    await expect(page.getByRole("alert")).toContainText("This browser blocks the storage signing in needs");
    expect(left).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("takes no token from a link this tab didn't start a sign-in for", async ({ page }) => {
    const asked = await onGithubIo(page);
    await page.goto(fromWorker());
    expect(page.url()).toBe(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    expect(await page.evaluate(() => sessionStorage.getItem("tallied.session"))).toBeNull();
    expect(asked).toEqual([]);
    expect(asked.saves).toEqual([]);
  });

  test("says what went wrong when GitHub won't give tallied.yml, and Try again asks again", async ({ page }) => {
    let status = 404;
    const asked = await signIn(page, { status: () => status });
    await expect(page.getByRole("alert")).toContainText("check the sign-in App is installed on this repo");
    await expect(page.getByRole("status")).toHaveText("Signed in · tallied.yml isn't open");
    status = 200;
    await page.getByRole("button", { name: "Try again" }).click();
    // The button is gone, so focus is on the heading, and stays there as the draft opens.
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(asked).toHaveLength(2);
    expect(asked.saves).toEqual([]);
  });

  test("signs out when the sign-in has ended, and forgets it", async ({ page }) => {
    await signIn(page, { status: 401 });
    await expect(page.getByRole("alert")).toContainText("Your sign-in has ended");
    await expect(page.getByRole("button", { name: "Sign in to edit" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("Sign out puts focus on the heading, and clears a problem the sign-in had", async ({ page }) => {
    await signIn(page, { status: 404 });
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
  });

  test("drops an answer that comes back after Sign out", async ({ page }) => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await signIn(page, { wait: held });
    await expect(page.getByRole("status")).toHaveText("Signed in · reading tallied.yml from GitHub");
    await page.getByRole("button", { name: "Sign out" }).click();
    const answered = page.waitForResponse("https://api.github.com/**");
    answer();
    // The whole answer has arrived, then two frames: the page has had its turn to handle it.
    await (await answered).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(draftStatus(page)).toHaveCount(0);
  });

  test("drops an answer asked for by a Settings since closed, once signed out", async ({ page }) => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let first = true;
    // The first read waits; the second, after Settings is opened again, waits forever, so only the first can answer.
    await signIn(page, {
      get wait() {
        const wait = first ? held : new Promise<void>(() => undefined);
        first = false;
        return wait;
      },
    });
    await expect(page.getByRole("status")).toHaveText("Signed in · reading tallied.yml from GitHub");
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    const answered = page.waitForResponse("https://api.github.com/**");
    answer();
    await (await answered).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(draftStatus(page)).toHaveCount(0);
  });

  test("never lets a second answer replace a draft already open and edited", async ({ page }) => {
    const answers: (() => void)[] = [];
    await signIn(page, {
      get wait() {
        return new Promise<void>((resolve) => void answers.push(resolve));
      },
    });
    await expect(page.getByRole("status")).toHaveText("Signed in · reading tallied.yml from GitHub");
    // Settings closed and opened again mid-read: a second read starts.
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect.poll(() => answers.length).toBe(2);
    answers[0]?.();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("switch", { name: "Count repos you don't own" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    const second = page.waitForResponse("https://api.github.com/**");
    answers[1]?.();
    await (await second).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await expect(page.getByRole("switch", { name: "Count repos you don't own" })).not.toBeChecked();
  });

  test("puts focus on the heading when GitHub ends the sign-in while Sign out has it", async ({ page }) => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await signIn(page, { status: 401, wait: held });
    await expect(page.getByRole("status")).toHaveText("Signed in · reading tallied.yml from GitHub");
    await page.getByRole("button", { name: "Sign out" }).focus();
    answer();
    await expect(page.getByRole("alert")).toContainText("Your sign-in has ended");
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
  });

  test("doesn't move focus when the draft opens on its own", async ({ page }) => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await signIn(page, { wait: held });
    await expect(page.getByRole("status")).toHaveText("Signed in · reading tallied.yml from GitHub");
    await section(page, "Schedule").focus();
    answer();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(section(page, "Schedule")).toBeFocused();
  });

  test("won't open a tallied.yml the run would refuse, and says where it's wrong", async ({ page }) => {
    await signIn(page, { body: TALLIED_YML.replace("timezone: America/New_York", "timezone: Mars/Olympus_Mons") });
    await expect(page.getByRole("alert")).toContainText("timezone: is not a time zone this runtime knows");
    await expect(draftStatus(page)).toHaveCount(0);
  });

  test("checks each edit, counts a default spelled out as no change, and Discard reads the file again", async ({
    page,
  }) => {
    const problems = watch(page);
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    const others = page.getByRole("switch", { name: "Count repos you don't own" });
    await expect(others).toBeChecked();
    await others.click();
    await expect(others).not.toBeChecked();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    // Back on, it's no change, though the file now spells out the default.
    await others.click();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
    expect(asked).toHaveLength(2);
    expect(asked.saves).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("draws a switch that's on with the accent track, over an animated background too", async ({ page }) => {
    await signIn(page);
    const others = page.getByRole("switch", { name: "Count repos you don't own" });
    await expect(others).toBeChecked();
    const fills = () =>
      others.evaluate((track) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--accent)";
        document.body.append(probe);
        const accent = getComputedStyle(probe).color;
        probe.remove();
        return { track: getComputedStyle(track).backgroundColor, accent };
      });
    const still = await fills();
    expect(still.track).toBe(still.accent);
    // The attribute an animated background puts on the page, which turns the other tracks to glass.
    await page.evaluate(() => document.documentElement.setAttribute("data-backdrop", "crt-warp"));
    const animated = await fills();
    expect(animated.track).toBe(animated.accent);
  });

  test("keeps the draft while the reader visits the other pages", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Full" }).click();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await expect(page.getByRole("radio", { name: "Full" })).toBeChecked();
  });

  test("keeps the draft and what Undo steps back through across a reload, without reading tallied.yml again", async ({
    page,
  }) => {
    const problems = watch(page);
    const asked = await signIn(page);
    await page.getByRole("radio", { name: "Full" }).click();
    await page.getByRole("switch", { name: "Count repos you don't own" }).click();
    const kept = () => page.evaluate(() => sessionStorage.getItem("tallied.draft"));
    await expect.poll(kept).toContain("countReposYouDontOwn: false");
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await expect(page.getByRole("radio", { name: "Full" })).toBeChecked();
    await expect(page.getByRole("switch", { name: "Count repos you don't own" })).not.toBeChecked();
    expect(asked).toHaveLength(1);
    // Undo steps back one edit at a time, after the reload too, and says what it stepped back.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("switch", { name: "Count repos you don't own" })).toBeChecked();
    const undid = page.getByRole("status").filter({ hasText: /^Undid/ });
    await expect(undid).toHaveText(/repos you don't own.*1 more to undo\./i);
    await expect(page.getByRole("radio", { name: "Full" })).toBeChecked();
    // The last step back takes Undo away, so focus goes to the heading.
    await page.getByRole("button", { name: "Undo" }).click();
    // Each Undo's message differs from the last, so a screen reader reads both.
    await expect(undid).toHaveText(/Nothing more to undo\.$/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    expect(problems).toEqual([]);
  });

  test("Discard takes the kept draft away, even when GitHub's file can't be read again", async ({ page }) => {
    let reads = 0;
    const asked = await signIn(page, { status: () => (reads++ === 0 ? 200 : 500) });
    const kept = () => page.evaluate(() => sessionStorage.getItem("tallied.draft"));
    await page.getByRole("radio", { name: "Full" }).click();
    await expect.poll(kept).toContain("coAuthoredLines: full");
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await kept()).toBeNull();
    // A reload doesn't bring the discarded draft back: it reads GitHub's file again.
    await page.reload();
    await expect.poll(() => asked.length).toBe(3);
    await expect(page.getByRole("radio", { name: "Full" })).toHaveCount(0);
  });

  test("Sign out takes the kept draft away", async ({ page }) => {
    await signIn(page);
    const kept = () => page.evaluate(() => sessionStorage.getItem("tallied.draft"));
    await page.getByRole("radio", { name: "Full" }).click();
    await expect.poll(kept).toContain("coAuthoredLines: full");
    await page.getByRole("button", { name: "Sign out" }).click();
    expect(await kept()).toBeNull();
  });

  test("after a reload, Discard reads GitHub's file rather than opening the kept draft again", async ({ page }) => {
    const asked = await signIn(page);
    const kept = () => page.evaluate(() => sessionStorage.getItem("tallied.draft"));
    await page.getByRole("radio", { name: "Full" }).click();
    await expect.poll(kept).toContain("coAuthoredLines: full");
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
    expect(asked).toHaveLength(2);
  });

  test("a kept draft with no sign-in is removed, and Settings stays read-only", async ({ page }) => {
    await onGithubIo(page);
    await page.addInitScript(() => {
      if (sessionStorage.getItem("tallied.session") === null)
        sessionStorage.setItem("tallied.draft", JSON.stringify({ original: "a: 1\n", text: "a: 2\n", history: [] }));
    });
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("tallied.draft"))).toBeNull();
  });

  test("a kept draft the run would no longer open isn't opened: GitHub's file is read instead", async ({ page }) => {
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.evaluate(() =>
      sessionStorage.setItem("tallied.draft", JSON.stringify({ original: "a: [1, 2", text: "a: [1, 2", history: [] })),
    );
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
    expect(asked).toHaveLength(2);
  });

  test("a new sign-in starts from GitHub's file, not a draft kept from an earlier one", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Full" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    // Back from the Worker, as a new page: the tab's storage still holds the earlier draft.
    await page.goto("about:blank");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
    expect(asked).toHaveLength(1);
  });

  test("a save ends what Undo can step back through", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await page.getByRole("button", { name: "Review and save" }).click();
    // Not while reviewing, either.
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  });

  test("fits the window where wide and tall enough: the page doesn't scroll, the open section does", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 864, height: 600 });
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    const scroll = (name: string) =>
      page.evaluate((name) => {
        const area = document.querySelector(`section[aria-labelledby='${name}']`);
        if (area === null) return undefined;
        const last = area.lastElementChild;
        return {
          page: document.documentElement.scrollHeight - window.innerHeight,
          overflow: getComputedStyle(area).overflowY,
          scrolls: area.scrollHeight > area.clientHeight,
          height: area.clientHeight,
          // Nothing after the last setting but the area's own padding: it ends where its content ends.
          after:
            last === null
              ? -1
              : area.scrollHeight -
                Math.max(
                  area.clientHeight,
                  last.getBoundingClientRect().bottom -
                    area.getBoundingClientRect().top +
                    area.scrollTop +
                    Number.parseFloat(getComputedStyle(area).paddingBottom),
                ),
        };
      }, name);
    const fitted = await scroll("settings-section");
    expect(fitted).toMatchObject({ overflow: "auto", scrolls: true });
    expect(fitted?.page).toBeLessThanOrEqual(0);
    expect(fitted?.after).toBeLessThanOrEqual(1);
    // Problems above it take a third of the height at most, so the open section keeps room.
    await section(page, "Advanced").click();
    for (let i = 0; i < 6; i++) {
      await page.getByLabel("A path to exclude").fill(`p${i}/**`);
      await page.getByRole("button", { name: "Add", exact: true }).click();
    }
    // Eight paths the run would refuse: a long list of problems above the section.
    for (let i = 1; i <= 8; i++) await page.getByLabel(`Excluded path ${i}`, { exact: true }).fill("");
    await expect(draftStatus(page)).toHaveText(/8 problems/);
    const squeezed = await scroll("settings-section");
    expect(squeezed?.page).toBeLessThanOrEqual(0);
    expect(squeezed?.height).toBeGreaterThan(200);
    // The review scrolls on its own too.
    await page.getByRole("button", { name: "Discard" }).click();
    await section(page, "Sources").click();
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect.poll(async () => (await scroll("settings-review"))?.overflow).toBe("auto");
    expect((await scroll("settings-review"))?.page).toBeLessThanOrEqual(0);
    // Too short to fit, and on a phone: the page scrolls as before.
    await page.getByRole("button", { name: "Back to editing" }).click();
    await page.setViewportSize({ width: 1440, height: 560 });
    await expect.poll(async () => (await scroll("settings-section"))?.overflow).toBe("visible");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await scroll("settings-section"))?.overflow).toBe("visible");
  });
});

/** The owner's tallied.yml with a second source, which the site's published settings haven't approved. */
const WITH_SECOND_SOURCE = TALLIED_YML.replace(
  "secret: TALLIED_SOURCE_1\n",
  "secret: TALLIED_SOURCE_1\n  - label: s2\n    kind: github\n    secret: TALLIED_SOURCE_2\n",
);
const approval = (page: Page) => page.getByRole("region", { name: /waiting for your approval/ });

test.describe("Approve and run", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  /**
   * Signs in and opens the Overview, where Approve and run is, once Settings (where signing in lands) has read
   * tallied.yml, so every read after that is the Overview's.
   */
  async function overview(page: Page, answer: GitHubAnswer = { body: WITH_SECOND_SOURCE }) {
    const asked = await signIn(page, answer);
    await expect.poll(() => asked.length).toBe(1);
    await page.getByRole("link", { name: "Overview" }).click();
    return asked;
  }
  const button = (page: Page) => page.getByRole("button", { name: "Approve and run" });
  const runStatus = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
  /**
   * Moves the clock on until the run is asked about again, and GitHub has answered. The page sets its next timer only
   * once it has handled the last answer, so the clock moves a second at a time until the ask comes.
   */
  async function nextAsk(page: Page) {
    let asked = false;
    void page
      .waitForResponse(/\/actions\/runs\/4242$/)
      .then(() => {
        asked = true;
      })
      .catch(() => undefined);
    await expect
      .poll(
        async () => {
          await page.clock.runFor(1_000);
          return asked;
        },
        { intervals: [50] },
      )
      .toBe(true);
  }
  const dispatched = (asked: { readonly saves: readonly SaveCall[] }) =>
    asked.saves.filter((call) => call.path === "/actions/workflows/tallied.yml/dispatches");

  test("a visitor's Overview shows nothing to approve and asks GitHub nothing", async ({ page }) => {
    const asked = await onGithubIo(page, { body: WITH_SECOND_SOURCE });
    await page.goto(`${GITHUB_IO}/dashboard/`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(button(page)).toHaveCount(0);
    expect(asked).toEqual([]);
    expect(asked.saves).toEqual([]);
  });

  test("signed in with nothing waiting, the Overview reads tallied.yml and shows nothing to approve", async ({
    page,
  }) => {
    const asked = await overview(page, {});
    // Settings' read, then the Overview's own.
    await expect.poll(() => asked.length).toBe(2);
    await page.waitForLoadState("networkidle");
    expect(asked).toHaveLength(2);
    expect(asked[1]?.auth).toBe(`Bearer ${TOKEN}`);
    await expect(approval(page)).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(button(page)).toHaveCount(0);
  });

  test("lists what's waiting, starts the approving run on the default branch, then says how it ended", async ({
    page,
  }) => {
    const problems = watch(page);
    await page.clock.install();
    const asked = await overview(page);
    await expect(page.getByRole("heading", { name: "1 change is waiting for your approval" })).toBeVisible();
    await expect(approval(page).getByRole("listitem")).toHaveText(["/sources/1: a new source"]);
    await button(page).click();
    const status = runStatus(page, "Run started");
    await expect(status).toBeVisible();
    await expect(page.locator("div[tabindex='-1']").filter({ has: status })).toBeFocused();
    await expect(page.getByRole("link", { name: "Open the run" })).toHaveAttribute(
      "href",
      "https://github.com/octo-cat/stats/actions/runs/4242",
    );
    expect(dispatched(asked).map((call) => call.body)).toEqual([
      { ref: "main", inputs: { approve: "true" }, return_run_details: true },
    ]);
    // The run is asked about after a while; it succeeded, but the site's tallied.json still waits for the source.
    await nextAsk(page);
    await expect(runStatus(page, "changes are still waiting")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    // Done takes the status away, so focus goes to the waiting list's heading.
    await expect(page.getByRole("heading", { name: "1 change is waiting for your approval" })).toBeFocused();
    expect(problems).toEqual([]);
  });

  test("asks again while the run goes on, and says when it didn't succeed", async ({ page }) => {
    await page.clock.install();
    await overview(page, {
      body: WITH_SECOND_SOURCE,
      runs: [
        { status: "queued", conclusion: null },
        { status: "in_progress", conclusion: null },
        { status: "completed", conclusion: "failure" },
      ],
    });
    await button(page).click();
    await expect(runStatus(page, "Run started. It takes a few minutes")).toBeVisible();
    await nextAsk(page);
    await nextAsk(page);
    await expect(runStatus(page, "Run started. It takes a few minutes")).toBeVisible();
    await nextAsk(page);
    await expect(runStatus(page, "The run didn't succeed")).toBeVisible();
  });

  test("says the changes were published once the run's tallied.json approves them", async ({ page }) => {
    await page.clock.install();
    await overview(page);
    // The run published settings that approve the second source.
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      file.settings.sources.push({ label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" });
      await route.fulfill({ response, json: file });
    });
    await button(page).click();
    await expect(runStatus(page, "Run started")).toBeVisible();
    await nextAsk(page);
    await expect(runStatus(page, "Approved: the run published the waiting changes.")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    // Nothing waits now, so focus goes to the Overview's heading.
    await expect(approval(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("a run GitHub can't be asked about is left to its page", async ({ page }) => {
    await page.clock.install();
    await overview(page, { body: WITH_SECOND_SOURCE, saveFails: { at: "GET /actions/runs/4242", status: 500 } });
    await button(page).click();
    await expect(runStatus(page, "It takes a few minutes")).toBeVisible();
    await nextAsk(page);
    await expect(runStatus(page, "Run started. Follow it on GitHub.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the run" })).toBeVisible();
  });

  test("a start GitHub refuses says the sign-in App needs Actions write, and starts nothing", async ({ page }) => {
    const asked = await overview(page, {
      body: WITH_SECOND_SOURCE,
      saveFails: { at: "POST /actions/workflows/tallied.yml/dispatches", status: 403 },
    });
    await button(page).click();
    await expect(page.getByRole("alert")).toContainText("check the sign-in App can write this repo's Actions");
    await expect(button(page)).toBeVisible();
    expect(dispatched(asked)).toHaveLength(1);
    // Old news once the reader leaves: back on the Overview, the refusal is gone.
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(button(page)).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("starts nothing when tallied.yml changed on GitHub since the list was made", async ({ page }) => {
    const asked = await overview(page);
    await expect(approval(page)).toBeVisible();
    await page.route("https://api.github.com/repos/octo-cat/stats/contents/tallied.yml", (route) =>
      route.fulfill({ status: 200, body: `${WITH_SECOND_SOURCE}# Changed since.\n` }),
    );
    await button(page).click();
    await expect(page.getByRole("alert")).toContainText("tallied.yml changed on GitHub since this list was made");
    expect(dispatched(asked)).toEqual([]);
  });

  test("when a changed tallied.yml leaves nothing waiting, says why nothing started and keeps focus", async ({
    page,
  }) => {
    const asked = await overview(page);
    await expect(approval(page)).toBeVisible();
    // Someone took the second source out since the list was made.
    await page.route("https://api.github.com/repos/octo-cat/stats/contents/tallied.yml", (route) =>
      route.fulfill({ status: 200, body: TALLIED_YML }),
    );
    await button(page).click();
    const box = page.getByRole("alert").filter({ hasText: "Nothing is waiting for your approval now." });
    await expect(box).toContainText("tallied.yml changed on GitHub since this list was made");
    await expect(approval(page)).toHaveCount(0);
    // Focus goes to the box that says why.
    await expect(page.getByRole("heading", { name: "Nothing is waiting for your approval now." })).toBeFocused();
    expect(dispatched(asked)).toEqual([]);
  });

  test("a start GitHub gives no run for links to the runs, and asks nothing more", async ({ page }) => {
    await page.clock.install();
    const asked = await overview(page, {
      body: WITH_SECOND_SOURCE,
      saveFails: { at: "POST /actions/workflows/tallied.yml/dispatches", status: 204 },
    });
    await button(page).click();
    await expect(runStatus(page, "Run started. Follow it on GitHub.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open the runs" })).toHaveAttribute(
      "href",
      "https://github.com/octo-cat/stats/actions",
    );
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await page.clock.runFor(60_000);
    expect(asked.saves.filter((call) => call.path.startsWith("/actions/runs/"))).toEqual([]);
  });

  test("a sign-in that ends while the run is followed signs out", async ({ page }) => {
    await page.clock.install();
    await overview(page, { body: WITH_SECOND_SOURCE, saveFails: { at: "GET /actions/runs/4242", status: 401 } });
    await button(page).click();
    await expect(runStatus(page, "It takes a few minutes")).toBeVisible();
    await nextAsk(page);
    await expect(runStatus(page, "Run started")).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("tallied.session"))).toBeNull();
    // Says so where the panel was, and focus, which was on the run's status, goes to that message, so it's read.
    await expect(page.getByText("Your sign-in has ended", { exact: false })).toBeFocused();
  });

  test("a sign-in that ends while focus is elsewhere is announced by the Overview's status line", async ({ page }) => {
    let reads = 0;
    // Settings' read works; the Overview's finds the sign-in has ended.
    await overview(page, {
      body: WITH_SECOND_SOURCE,
      status: () => {
        reads += 1;
        return reads === 1 ? 200 : 401;
      },
    });
    const line = page.locator("p.sr-only[role=status]").filter({ hasText: "Your sign-in has ended" });
    await expect(line).toHaveCount(1);
    await expect(page.getByText("Your sign-in has ended", { exact: false }).first()).toBeVisible();
    // Focus wasn't in the panel, so it stays where the reader left it.
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

  test("a sign-in that ends when the run is started signs out and says so", async ({ page }) => {
    const asked = await overview(page, {
      body: WITH_SECOND_SOURCE,
      saveFails: { at: "POST /actions/workflows/tallied.yml/dispatches", status: 401 },
    });
    await button(page).click();
    await expect(page.getByText("Your sign-in has ended", { exact: false })).toBeFocused();
    await expect(button(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sign in again from Settings" })).toHaveAttribute("href", "#settings");
    expect(dispatched(asked)).toHaveLength(1);
  });

  test("says so when tallied.json can't be read again after the run", async ({ page }) => {
    await page.clock.install();
    await overview(page);
    await button(page).click();
    await expect(runStatus(page, "It takes a few minutes")).toBeVisible();
    await page.route(`${GITHUB_IO}/tallied.json`, (route) => route.fulfill({ status: 500, body: "" }));
    await nextAsk(page);
    await expect(runStatus(page, "couldn't be read again")).toBeVisible();
  });

  test("says so when tallied.yml can't be read, or the run would refuse it", async ({ page }) => {
    await overview(page, { body: WITH_SECOND_SOURCE, status: 403 });
    // Found on opening the Overview, so announced politely, not as an alert.
    await expect(page.getByRole("status").filter({ hasText: "Waiting changes couldn't be checked." })).toBeVisible();
    await page.goto("about:blank");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await overview(page, { body: `${WITH_SECOND_SOURCE}unknownSetting: true\n` });
    const refused = page.getByRole("status").filter({ hasText: "tallied.yml has problems the run would refuse." });
    await expect(refused).toBeVisible();
    await expect(refused.getByRole("link", { name: "Open Settings to see where" })).toHaveAttribute(
      "href",
      "#settings",
    );
  });

  test("fits every width with the waiting list, a run's status and a problem", async ({ page }) => {
    for (const width of [320, 390, 768, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await overview(page);
      await expect(approval(page)).toBeVisible();
      expect([width, "list", await page.evaluate(overflowing)]).toEqual([width, "list", []]);
      await button(page).click();
      await expect(runStatus(page, "Run started")).toBeVisible();
      expect([width, "status", await page.evaluate(overflowing)]).toEqual([width, "status", []]);
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await overview(page, { body: `${WITH_SECOND_SOURCE}unknownSetting: true\n` });
      await expect(page.getByRole("status").filter({ hasText: "the run would refuse" })).toBeVisible();
      expect([width, "refused", await page.evaluate(overflowing)]).toEqual([width, "refused", []]);
    }
  });
});

test.describe("Help", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  const reader = (page: Page) => page.locator("main article").locator("..");
  /** The top of `section` against the top of the column it scrolls in, once any glide has settled. */
  async function settledOffset(page: Page, name: string) {
    const heading = page.getByRole("heading", { name, level: 3 });
    let last = Number.NaN;
    await expect
      .poll(async () => {
        const now = await heading.evaluate((el) => {
          const box = el.closest("section")?.getBoundingClientRect().top ?? 0;
          const column = el.closest("article")?.parentElement?.getBoundingClientRect().top ?? 0;
          return Math.round(box - column);
        });
        const still = now === last;
        last = now;
        return still;
      })
      .toBe(true);
    return last;
  }

  test("opens from the header on the Schedule topic, with the page's status, and no console errors", async ({
    page,
  }) => {
    const problems = watch(page);
    await open(page, "full");
    await page.getByRole("link", { name: "Help" }).click();
    await expect(page).toHaveURL(/#help$/);
    await expect(page).toHaveTitle("Help · Tallied");
    await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeFocused();
    await expect(page.getByRole("link", { name: "Help" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Schedule", level: 2 })).toBeVisible();
    const status = page.getByRole("region", { name: "Your page right now" });
    await expect(status).toContainText(/Updated .* ago/);
    // Signed out, the hour isn't known.
    await expect(status).toContainText("Publishes once a day, from your hour");
    expect(problems).toEqual([]);
  });

  test("glides to a section picked in the outline, focuses it and marks it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#help");
    const outline = page.getByRole("navigation", { name: "On this page" });
    await outline.getByRole("button", { name: "Workflows from before v0.9.0" }).click();
    const heading = page.getByRole("heading", { name: "Workflows from before v0.9.0", level: 3 });
    await expect(heading).toBeFocused();
    const target = page.locator("section", { has: heading });
    await expect(target.getByText("You were looking for this")).toBeVisible();
    // It's at the top of the reading column, which scrolled, not the window.
    expect(Math.abs(await settledOffset(page, "Workflows from before v0.9.0"))).toBeLessThan(24);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await reader(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(outline.getByRole("button", { name: "Workflows from before v0.9.0" })).toHaveAttribute(
      "aria-current",
      "location",
    );
    // The contents' section list does the same, for another topic.
    await page
      .getByRole("navigation", { name: "Help topics" })
      .getByRole("button", { name: /^Privacy/ })
      .click();
    await page
      .getByRole("navigation", { name: "Help topics" })
      .getByRole("button", { name: "Run logs on a public repo" })
      .click();
    await expect(page.getByRole("heading", { name: "Run logs on a public repo", level: 3 })).toBeFocused();
    await expect(target).toHaveCount(0);
  });

  test("searches every topic, highlights what it found, and opens a result at its section", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#help");
    // From partway down a topic, the results still start at the top of the column.
    await page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("button", { name: "Change the hour" })
      .click();
    await expect.poll(() => reader(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.getByRole("searchbox", { name: "Search help" }).fill("freshness alarm");
    await expect
      .poll(() =>
        page
          .locator("#help-results")
          .locator("../..")
          .evaluate((el) => el.scrollTop),
      )
      .toBe(0);
    await expect(page.getByRole("heading", { name: "3 found for “freshness alarm”" })).toBeVisible();
    await expect(page.locator("main mark").first()).toHaveText(/freshness|alarm/i);
    await page.getByRole("button", { name: /The freshness alarm emailed me/ }).click();
    await expect(page.getByRole("heading", { name: "Troubleshooting", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "The freshness alarm emailed me", level: 3 })).toBeFocused();
    await expect(page.getByText("You were looking for this")).toBeVisible();
    // Escape clears the box.
    await page.getByRole("searchbox", { name: "Search help" }).fill("zzzz");
    await expect(page.getByRole("heading", { name: "Nothing found for “zzzz”" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search help" }).press("Escape");
    await expect(page.getByRole("heading", { name: "Troubleshooting", level: 2 })).toBeVisible();
  });

  test("narrows each topic to what the reader wants to do", async ({ page }) => {
    await page.goto("/full/dashboard/#help");
    await page.getByRole("button", { name: /^Make a change \d+ sections?$/ }).click();
    const pill = page.getByRole("button", { name: /^Make a change \d+ sections?$/ });
    await expect(pill).toHaveAttribute("aria-pressed", "true");
    // Focus stays on the filter.
    await expect(pill).toBeFocused();
    const titles = page.locator("main article section h3");
    await expect(titles).toHaveText(["Change the hour", "Wake once a day instead"]);
  });

  test("a link to a section the filters hide clears them, so it shows", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: WITH_SECOND_SOURCE });
    await page.getByRole("link", { name: "Help" }).click();
    // "Understand" hides Troubleshooting's "A change is waiting", a fix; the status strip's button links to it.
    await page.getByRole("button", { name: /^Understand \d+ sections?$/ }).click();
    await expect(page.getByRole("button", { name: /^All \d+ sections?$/ })).toHaveAttribute("aria-pressed", "false");
    const status = page.getByRole("region", { name: "Your page right now" });
    await status.getByRole("button", { name: /1 change waits for your approval/ }).click();
    await expect(page.getByRole("heading", { name: "A change is waiting", level: 3 })).toBeFocused();
    // The filters are cleared: All again, and Only my setup off.
    await expect(page.getByRole("button", { name: /^All \d+ sections?$/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("switch", { name: /Only my setup/ })).toHaveAttribute("aria-checked", "false");
  });

  test("fits every width from a phone to a desktop, and where it's roomy only its columns scroll", async ({ page }) => {
    for (const width of [320, 390, 768, 900, 1152, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/full/dashboard/#help");
      await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
      for (const topic of [
        "Schedule",
        "Cost",
        "Settings and approvals",
        "Your numbers",
        "Privacy",
        "Cards",
        "Troubleshooting",
      ]) {
        await page
          .getByRole("navigation", { name: "Help topics" })
          .getByRole("button", { name: new RegExp(`^${topic}`) })
          .click();
        await expect(page.getByRole("heading", { name: topic, level: 2 })).toBeVisible();
        expect([width, topic, await page.evaluate(overflowing)]).toEqual([width, topic, []]);
      }
      if (width >= 1152) {
        expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
      }
      // A search's results fit too.
      await page.getByRole("searchbox", { name: "Search help" }).fill("tallied.yml");
      await expect(page.locator("#help-results")).toBeVisible();
      expect([width, "search", await page.evaluate(overflowing)]).toEqual([width, "search", []]);
      await page.getByRole("searchbox", { name: "Search help" }).fill("");
    }
  });

  test("on a roomy window too short for its columns, sits them side by side and the window scrolls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 560 });
    await page.goto("/full/dashboard/#help");
    await expect(page.getByRole("navigation", { name: "On this page" })).toBeVisible();
    expect(await page.evaluate(overflowing)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(true);
    // Picking a section scrolls the window to it.
    await page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("button", { name: "Workflows from before v0.9.0" })
      .click();
    await expect(page.getByRole("heading", { name: "Workflows from before v0.9.0", level: 3 })).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });

  test("reads to a screen reader without saying a name twice or running facts together", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/#help");
    // The status strip's facts are separate paragraphs, so they're read with a pause between them.
    const status = page.getByRole("region", { name: "Your page right now" });
    await expect(status.getByRole("paragraph")).toHaveText([
      /Updated .* ago/,
      "Publishes once a day, from your hour",
      "Days in UTC",
    ]);
    // The search box is named once, by itself, with no hidden word beside it read on its own.
    await expect(page.getByRole("searchbox", { name: "Search help" })).toBeVisible();
    await expect(page.locator("main label").getByText("Search help", { exact: true })).toHaveCount(0);
    // The day chart's label reads as a sentence, and its legend isn't read again after it.
    await expect(page.getByRole("img", { name: /^24 wakes a day/ })).toHaveAccessibleName(
      /The first wake after 06:00, the default hour, publishes;/,
    );
    const day = await page.getByRole("region", { name: "Your day at a glance" }).ariaSnapshot();
    expect(day).not.toContain("Catches up if needed");
    expect(day).not.toContain("figure");
    // A code example's file is named once, by the box that scrolls it.
    await page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("button", { name: "Change the hour" })
      .click();
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - paragraph: /yourself, on GitHub or in a clone/
      - region "tallied.yml": /schedule/
    `);
    // The cost meter's label gives both figures, and its caption isn't read again after it.
    await page.getByRole("navigation", { name: "Help topics" }).getByRole("button", { name: /^Cost/ }).click();
    const meter = page.getByRole("img", { name: /^About \d+ of GitHub Free's [\d,]+ minutes a month/ });
    await expect(meter).toBeVisible();
    const cost = await page.getByRole("region", { name: "On a private repo" }).ariaSnapshot();
    expect(cost).not.toContain("GitHub Free:");
    expect(cost).not.toContain("figure");
    // No topic draws a figure whose caption repeats what its chart or box is already named.
    for (const topic of [
      "Schedule",
      "Cost",
      "Settings and approvals",
      "Your numbers",
      "Privacy",
      "Cards",
      "Troubleshooting",
    ]) {
      await page
        .getByRole("navigation", { name: "Help topics" })
        .getByRole("button", { name: new RegExp(`^${topic}`) })
        .click();
      await expect(page.getByRole("heading", { name: topic, level: 2 })).toBeVisible();
      expect([topic, await page.getByRole("figure").count()]).toEqual([topic, 0]);
    }
  });

  test("opens even when tallied.json can't be read, and says so", async ({ page }) => {
    await page.route("**/tallied.json*", (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto("/full/dashboard/#help");
    await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Your page right now" })).toContainText(
      "tallied.json couldn't be read",
    );
    await expect(page.getByText("On your page")).toHaveCount(0);
  });

  test("signed in, says when it next publishes and what waits, and takes the reader there", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: WITH_SECOND_SOURCE });
    await page.getByRole("link", { name: "Help" }).click();
    const status = page.getByRole("region", { name: "Your page right now" });
    await expect(status).toContainText(/Next: (Today|Tomorrow|Due now), from 06:00/);
    // The day chart says the hour is the owner's own.
    await expect(page.getByRole("img", { name: /^24 wakes a day/ })).toHaveAccessibleName(
      /The first wake after your hour, 06:00, publishes;/,
    );
    await expect(
      page.getByRole("navigation", { name: "Help topics" }).getByRole("button", { name: /^Settings and approvals/ }),
    ).toContainText("1 waiting");
    await status.getByRole("button", { name: /1 change waits for your approval/ }).click();
    await expect(page.getByRole("heading", { name: "A change is waiting", level: 3 })).toBeFocused();
    await expect(page.locator("main article")).toContainText("/sources/1: a new source");
  });

  test("signed in, signs out when GitHub refuses the sign-in, with no console errors", async ({ page }) => {
    const problems = watch(page);
    let refused = false;
    // The page the sign-in lands on reads tallied.yml as GitHub answers it; from Help on, GitHub refuses the token.
    await signIn(page, { status: () => (refused ? 401 : 200) });
    await page.waitForLoadState("networkidle");
    refused = true;
    await page.getByRole("link", { name: "Help" }).click();
    const status = page.getByRole("region", { name: "Your page right now" });
    await expect(status).toContainText("Publishes once a day, from your hour");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("button", { name: "Sign in to edit" })).toBeVisible();
    expect(problems.filter((p) => !p.includes("401"))).toEqual([]);
  });

  test("signed in, says why when tallied.yml can't be read, and keeps its general text", async ({ page }) => {
    let failing = false;
    await signIn(page, { status: () => (failing ? 500 : 200) });
    await page.waitForLoadState("networkidle");
    failing = true;
    await page.getByRole("link", { name: "Help" }).click();
    const status = page.getByRole("region", { name: "Your page right now" });
    // It says why, as GitHub's answer gives it.
    await expect(status).toContainText("GitHub answered 500 to reading tallied.yml");
    await expect(status).not.toContainText("Next:");
    await expect(page.getByRole("heading", { name: "Schedule", level: 2 })).toBeVisible();
  });
});

test.describe("accessibility checks", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  /** Every view a reader can reach without signing in: the four pages, and the Overview's Trophies tab. */
  const VIEWS = ["overview", "trophies", "studio", "settings", "help"] as const;
  type View = (typeof VIEWS)[number];

  /** Opens a view of a site's dashboard. Trophies is a tab of the Overview's deck, where the site has data for one. */
  async function visit(page: Page, site: string, view: View): Promise<void> {
    await open(page, site, view === "overview" || view === "trophies" ? "" : `#${view}`);
    // Help and the Card studio load their own scripts, so their heading comes a moment after the page's.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (view !== "trophies") return;
    await tab(page, "Trophies").click();
    await expect(tab(page, "Trophies")).toHaveAttribute("aria-selected", "true");
  }

  /**
   * What axe finds against WCAG 2.2 A and AA (2.5.8's 24px targets included) and its best practices, as one line per
   * rule: its id, how many elements, and the first element's selector, so a failure says where to look.
   */
  async function scan(page: Page): Promise<string[]> {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    return result.violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0]?.target.join(" ") ?? ""}`);
  }

  for (const scheme of ["dark", "light"] as const) {
    test(`axe finds nothing on any page, ${scheme}, from a phone to a desktop`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const view of VIEWS) {
          await visit(page, "full", view);
          expect([width, view, await scan(page)]).toEqual([width, view, []]);
        }
      }
    });
  }

  test("axe finds nothing on any page of a site with nothing published yet, an older or a broken file", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // A site with no data, or data the page can't read, has no deck, so no Trophies tab.
    const sites = [
      ["no-data", false],
      ["older", false],
      ["broken", false],
      ["no-snippet", true],
      ["no-split", true],
    ] as const;
    for (const [site, deck] of sites) {
      for (const view of VIEWS.filter((v) => deck || v !== "trophies")) {
        await visit(page, site, view);
        expect([site, view, await scan(page)]).toEqual([site, view, []]);
      }
    }
  });

  test("axe finds nothing in Settings at the smallest window it fits, signed out and signed in", async ({ page }) => {
    await page.setViewportSize({ width: 864, height: 600 });
    await onGithubIo(page);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    for (const name of SECTIONS) {
      await section(page, name).click();
      expect(["signed out", name, await scan(page)]).toEqual(["signed out", name, []]);
    }
    await page.goto("about:blank");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    for (const name of SECTIONS) {
      await section(page, name).click();
      expect(["signed in", name, await scan(page)]).toEqual(["signed in", name, []]);
    }
    // With a list of problems in the box above the section, which then scrolls on its own.
    await section(page, "Advanced").click();
    for (let i = 1; i <= 2; i++) await page.getByLabel(`Excluded path ${i}`, { exact: true }).fill("");
    await expect(page.getByRole("region", { name: "Problems and messages" })).toBeVisible();
    expect(["problems", await scan(page)]).toEqual(["problems", []]);
  });

  test("picks a time zone from a searchable list by keyboard, and can unset it", async ({ page }) => {
    await signIn(page);
    await section(page, "Schedule").click();
    await zoneButton(page, "America/New_York").click();
    await page.getByPlaceholder("Search time zones").fill("berlin");
    await page.keyboard.press("Enter");
    await expect(zoneButton(page, "Europe/Berlin")).toBeVisible();
    await expect(section(page, "Schedule")).toContainText("Europe/Berlin");
    // The search starts empty again, on the zone already chosen, so Enter straight away changes nothing.
    await zoneButton(page, "Europe/Berlin").click();
    await expect(page.getByPlaceholder("Search time zones")).toHaveValue("");
    await expect(page.getByPlaceholder("Search time zones")).toBeFocused();
    await expect(page.getByRole("option", { name: /^Europe\/Berlin/ })).toHaveAttribute("aria-selected", "true");
    await page.getByPlaceholder("Search time zones").fill("not set");
    await page.keyboard.press("Enter");
    await expect(zoneButton(page, "UTC (not set)")).toBeVisible();
    // With no zone set, it opens on Not set, so Enter straight away doesn't write UTC into the file.
    await zoneButton(page, "UTC (not set)").click();
    await expect(page.getByPlaceholder("Search time zones")).toBeFocused();
    await expect(page.getByRole("option", { name: /^Not set \(UTC\)/ })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(zoneButton(page, "UTC (not set)")).toBeVisible();
  });

  test("picks the hour it publishes from, from a searchable list, and can unset it", async ({ page }) => {
    await signIn(page);
    await section(page, "Schedule").click();
    const hour = (text: string) => page.getByRole("button", { name: `Publishes from: ${text}` });
    await expect(section(page, "Schedule")).toContainText("America/New_York · from 06:00 (default)");
    await hour("06:00 (default)").click();
    await expect(page.getByPlaceholder("Search hours")).toBeFocused();
    await page.getByPlaceholder("Search hours").fill("22");
    await page.keyboard.press("Enter");
    await expect(hour("22:00")).toBeVisible();
    await expect(section(page, "Schedule")).toContainText("America/New_York · from 22:00");
    await expect(draftStatus(page)).toHaveText(/Changed/);
    // It opens on the hour chosen; Not set takes the file back to how it was.
    await hour("22:00").click();
    await expect(page.getByPlaceholder("Search hours")).toBeFocused();
    await expect(page.getByRole("option", { name: /^22:00/ })).toHaveAttribute("aria-selected", "true");
    await page.getByPlaceholder("Search hours").fill("not set");
    await page.keyboard.press("Enter");
    await expect(hour("06:00 (default)")).toBeVisible();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    // The section links to how the run time works.
    await page.getByRole("link", { name: "How the run time works" }).click();
    await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  });

  test("keeps a path being typed that the run would refuse, names where it's wrong, and still edits the list", async ({
    page,
  }) => {
    await signIn(page);
    await section(page, "Advanced").click();
    const first = page.getByLabel("Excluded path 1", { exact: true });
    await first.fill("");
    await expect(page.getByRole("alert")).toContainText("exclude › item 1: isn't in a form this setting takes");
    await expect(draftStatus(page)).toHaveText(/1 problem/);
    // A problem is something to discard too.
    await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
    await expect(first).toHaveValue("");
    // While the draft has the problem, a removal and an add still go by the file's own list.
    await page.getByRole("button", { name: "Remove excluded path 2" }).click();
    await expect(page.getByLabel("Excluded path 2", { exact: true })).toHaveCount(0);
    await page.getByLabel("A path to exclude").fill("dist/**");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByLabel("Excluded path 2", { exact: true })).toHaveValue("dist/**");
    await first.fill("vendor/**");
    await expect(page.getByRole("alert")).toHaveCount(0);
    // Removing the last path moves focus to the field for a new one, not to the page's start.
    await page.getByRole("button", { name: "Remove excluded path 2" }).click();
    await expect(page.getByLabel("A path to exclude")).toBeFocused();
  });

  test("offers Review and save only for a draft that's changed and that the run would take", async ({ page }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    const review = page.getByRole("button", { name: "Review and save" });
    await expect(review).toHaveCount(0);
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(review).toBeVisible();
    await section(page, "Advanced").click();
    await page.getByLabel("Excluded path 1", { exact: true }).fill("");
    await expect(draftStatus(page)).toHaveText(/1 problem/);
    await expect(review).toHaveCount(0);
  });

  test("shows what changed, saves it as a pull request on a new branch, and links to it", async ({ page }) => {
    const problems = watch(page);
    const asked = await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    const heading = page.getByRole("heading", { name: "Changes to tallied.yml" });
    await expect(heading).toBeFocused();
    // The added line, marked by name for a screen reader, with the lines around it and the rest folded away.
    await linesTab(page).click();
    const diff = page.getByRole("list").filter({ hasText: "coAuthoredLines" });
    await expect(diff).toContainText("Added: coAuthoredLines: split");
    await expect(diff).toContainText("6 unchanged lines");
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    // The review's buttons have gone, so focus is on the message that took their place.
    await expect(page.getByRole("status").filter({ hasText: "Saved as a pull request." })).toBeFocused();
    await expect(page.getByRole("link", { name: "Open the pull request" })).toHaveAttribute(
      "href",
      "https://github.com/octo-cat/stats/pull/7",
    );
    expect(asked.saves.map((call) => `${call.method} ${call.path}`)).toEqual([
      "GET ",
      "GET /git/ref/heads/main",
      `GET /contents/tallied.yml?ref=${COMMIT}`,
      "POST /git/refs",
      "PUT /contents/tallied.yml",
      "POST /pulls",
    ]);
    const commit = asked.saves[4]?.body as { content: string; branch: string };
    const saved = Buffer.from(commit.content, "base64").toString("utf8");
    expect(saved).toContain("coAuthoredLines: split");
    // The file's own comment, kept as written.
    expect(saved.startsWith("# My Tallied settings.")).toBe(true);
    expect(commit.branch).toMatch(/^tallied-settings-\d{8}-\d{6}$/);
    // Saved: nothing new to save until the draft changes again.
    await expect(page.getByRole("button", { name: "Review and save" })).toHaveCount(0);
    await page.getByRole("radio", { name: "Full" }).click();
    await expect(page.getByRole("button", { name: "Review and save" })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("won't save over a tallied.yml someone changed on GitHub since it opened", async ({ page }) => {
    const asked = await signIn(page, { changedOnGitHub: `${TALLIED_YML}# edited on GitHub\n` });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByRole("alert")).toContainText("tallied.yml changed on GitHub since Settings opened it");
    expect(asked.saves.filter((call) => call.method !== "GET")).toEqual([]);
  });

  test("a sign-in that ends while saving signs out and says the draft wasn't saved, and the message stays", async ({
    page,
  }) => {
    const asked = await signIn(page, { saveFails: { at: "POST /git/refs", status: 401 } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByRole("alert")).toContainText("Your sign-in ended before Settings could save");
    await expect(page.getByRole("button", { name: "Sign in to edit" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    // Still there once the page has settled after signing out.
    await expect(page.getByRole("status").first()).toHaveText("Published settings · read-only");
    await expect(page.getByRole("alert")).toContainText("the draft wasn't saved");
    // The branch was never made, so nothing was written, and nothing deleted.
    expect(asked.saves.filter((call) => call.method !== "GET" && call.path !== "/git/refs")).toEqual([]);
  });

  test("a step that fails says so, removes the branch it made, and offers Review and save again", async ({ page }) => {
    const asked = await signIn(page, { saveFails: { at: "PUT /contents/tallied.yml", status: 403 } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByRole("alert")).toContainText("GitHub refused committing tallied.yml");
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    expect(asked.saves.at(-1)?.method).toBe("DELETE");
    await expect(page.getByRole("button", { name: "Review and save" })).toBeVisible();
    await expect(draftStatus(page)).toHaveText(/Changed/);
  });

  test("Discard while reviewing drops the review with the draft and reads the file again", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toHaveCount(0);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(page.getByRole("radio", { name: "None" })).toBeChecked();
  });

  test("saves once while a save runs: Save, Back to editing and Discard wait for it", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Held at its first step, so a second save would show at once as a second read of the repo.
    const asked = await signIn(page, { saveWaits: { at: "GET ", wait: held } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    const save = page.getByRole("button", { name: "Save as pull request" });
    await save.click();
    await expect(draftStatus(page)).toHaveText("Draft · saving as a pull request");
    const saving = page.getByRole("button", { name: "Saving…" });
    await expect(saving).toBeFocused();
    // They're aria-disabled, which Playwright won't click on its own: forced, to check the page ignores them.
    await expect(saving).toHaveAttribute("aria-disabled", "true");
    await saving.click({ force: true });
    await page.getByRole("button", { name: "Back to editing" }).click({ force: true });
    await page.getByRole("button", { name: "Discard" }).click({ force: true });
    await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toBeVisible();
    release();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    expect(asked.saves.filter((call) => call.method === "GET" && call.path === "")).toHaveLength(1);
    expect(asked.saves.filter((call) => call.method === "POST" && call.path === "/git/refs")).toHaveLength(1);
  });

  test("leaves focus where the reader moved while it saved", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await signIn(page, { saveWaits: { at: "POST /pulls", wait: held } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    const overview = page.getByRole("link", { name: "Overview" });
    await overview.focus();
    release();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    await expect(overview).toBeFocused();
  });

  test("drops a save's answer once signed out, and shows neither a saved message nor a problem", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await signIn(page, { saveWaits: { at: "POST /pulls", wait: held } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("status").first()).toHaveText("Published settings · read-only");
    const answered = page.waitForResponse("https://api.github.com/repos/octo-cat/stats/pulls");
    release();
    await (await answered).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(page.getByText("Saved as a pull request.")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("status").first()).toHaveText("Published settings · read-only");
  });

  test("drops a save that fails after signing out, showing no problem on the signed-out page", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const asked = await signIn(page, {
      saveWaits: { at: "POST /pulls", wait: held },
      saveFails: { at: "POST /pulls", status: 422 },
    });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("status").first()).toHaveText("Published settings · read-only");
    // The failed save removes its branch, and settles once that's answered: then two frames for the page to act.
    const removed = page.waitForResponse((response) => response.request().method() === "DELETE");
    release();
    await (await removed).finished();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(asked.saves.at(-1)?.method).toBe("DELETE");
  });

  test("keeps a save under way while the reader visits other pages: no second save, no Discard", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const asked = await signIn(page, { saveWaits: { at: "POST /pulls", wait: held } });
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(draftStatus(page)).toHaveText("Draft · saving as a pull request");
    await expect(page.getByRole("button", { name: "Review and save" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Discard" })).toHaveAttribute("aria-disabled", "true");
    // Forced, as they're aria-disabled: the page coming back still won't start a second save or drop the draft.
    await page.getByRole("button", { name: "Saving…" }).click({ force: true });
    await page.getByRole("button", { name: "Discard" }).click({ force: true });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    // A second save would show at once as a second read of the repo, which the mock records before it waits.
    expect(asked.saves.filter((call) => call.method === "GET" && call.path === "")).toHaveLength(1);
    await expect(draftStatus(page)).toHaveText("Draft · saving as a pull request");
    release();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    expect(asked.saves.filter((call) => call.path === "/git/refs")).toHaveLength(1);
  });

  test("keeps the saved pull request while the reader visits other pages, without offering the same save again", async ({
    page,
  }) => {
    const asked = await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("link", { name: "Open the pull request" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Review and save" })).toHaveCount(0);
    expect(asked.saves.filter((call) => call.path === "/pulls")).toHaveLength(1);
  });

  test("keeps a review open across pages, with focus on the page's heading when the reader comes back", async ({
    page,
  }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toBeFocused();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
  });

  test("offers Discard only once there's something to discard", async ({ page }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    const discard = page.getByRole("button", { name: "Discard" });
    await expect(discard).toHaveCount(0);
    await page.getByRole("radio", { name: "Split" }).click();
    await expect(discard).toBeVisible();
    // Back to the file as opened (None is the default, spelled out or not): nothing to discard again.
    await page.getByRole("radio", { name: "None" }).click();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(discard).toHaveCount(0);
  });

  test("says the changes in words, then marks only the words that changed in each line", async ({ page }) => {
    await signIn(page);
    await section(page, "Schedule").click();
    await zoneButton(page, "America/New_York").click();
    await page.getByPlaceholder("Search time zones").fill("berlin");
    await page.keyboard.press("Enter");
    await expect(zoneButton(page, "Europe/Berlin")).toBeVisible();
    await section(page, "Sources").click();
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: "2 changes" });
    await expect(summary).toContainText("Lines in shared commitswas None→now Split");
    await expect(summary).toContainText("Time zonewas America/New_York→now Europe/Berlin");
    // Neither gets a mark: they change how or when your own work is counted, not what's shown.
    await expect(summary).not.toContainText("Shows");
    await expect(page.getByRole("tab", { name: "Changes (2)" })).toBeVisible();
    await linesTab(page).click();
    const lines = page.getByRole("region", { name: "Changed lines of tallied.yml" });
    // In the changed line, the shared "timezone: " and "/" aren't marked; the zone's words are, as deleted and inserted.
    await expect(lines.locator("del")).toHaveText(["America", "New_York"]);
    await expect(lines.locator("ins")).toHaveText(["Europe", "Berlin"]);
  });

  test("names a new order of the excluded paths as a change", async ({ page }) => {
    await signIn(page);
    await section(page, "Advanced").click();
    await page.getByRole("button", { name: "Remove excluded path 1" }).click();
    await page.getByLabel("A path to exclude").fill("docs/**");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: "1 change" });
    await expect(summary).toContainText("Excluded pathswas docs/**, *.snap→now *.snap, docs/**");
  });

  test("shows only the changes, or the whole file, in one column or side by side", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await linesTab(page).click();
    const lines = page.getByRole("region", { name: "Changed lines of tallied.yml" });
    await expect(lines).toContainText("6 unchanged lines");
    await page
      .getByRole("radiogroup", { name: "How much of the file" })
      .getByRole("radio", { name: "Whole file" })
      .click();
    await expect(lines).not.toContainText("unchanged line");
    await expect(lines).toContainText("secret: TALLIED_SOURCE_1");
    await page.getByRole("radiogroup", { name: "Show the lines" }).getByRole("radio", { name: "Split" }).click();
    // The added line has nothing beside it on the left, said so for a screen reader.
    await expect(lines).toContainText("As opened: nothing");
    await expect(lines.getByRole("listitem").filter({ hasText: "coAuthoredLines" })).toHaveCount(1);
    await page
      .getByRole("radiogroup", { name: "How much of the file" })
      .getByRole("radio", { name: "Changes only" })
      .click();
    await expect(lines).toContainText("6 unchanged lines");
  });

  test("on a phone, keeps the lines in one column, wrapped, even with Split chosen on a wide screen", async ({
    page,
  }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    // A path long enough to run past a phone's width.
    await section(page, "Advanced").click();
    await page.getByLabel("A path to exclude").fill(`${"very-long-folder-name/".repeat(6)}**`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await section(page, "Sources").click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await linesTab(page).click();
    await page.getByRole("radiogroup", { name: "Show the lines" }).getByRole("radio", { name: "Split" }).click();
    const lines = page.getByRole("region", { name: "Changed lines of tallied.yml" });
    const splitRow = lines.getByRole("listitem").filter({ hasText: "As opened: nothing" }).last();
    await expect(splitRow).toBeVisible();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(page.getByRole("radiogroup", { name: "Show the lines" })).toBeHidden();
    // One column: the side-by-side rows are hidden, and an added line is its own row.
    await expect(splitRow).toBeHidden();
    await expect(lines.getByRole("listitem").filter({ hasText: "Added: coAuthoredLines: split" })).toBeVisible();
    // Wrapped: nothing in the box runs past its edge, so it doesn't scroll sideways.
    expect(await lines.evaluate((box) => box.scrollWidth <= box.clientWidth)).toBe(true);
  });

  test("lets a keyboard reach the changed lines, to scroll a long one", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toBeFocused();
    // The tabs come first, one Tab stop, the arrow keys moving between them; then on the lines' tab, the two toggles,
    // one Tab stop each, then the lines.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("tab", { name: /^Changes/ })).toBeFocused();
    // The Changes panel holds no control, so it's a Tab stop of its own.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("tabpanel")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("ArrowRight");
    await expect(linesTab(page)).toBeFocused();
    await expect(linesTab(page)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: "Unified" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: "Changes only" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("region", { name: "Changed lines of tallied.yml" })).toBeFocused();
  });

  test("Back to editing returns to the sections with the draft as it was", async ({ page }) => {
    await signIn(page);
    await page.getByRole("radio", { name: "Split" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await page.getByRole("button", { name: "Back to editing" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeFocused();
    await expect(page.getByRole("radio", { name: "Split" })).toBeChecked();
    await expect(draftStatus(page)).toHaveText(/Changed/);
  });

  test("fits every width with the changes to save on screen", async ({ page }) => {
    for (const width of [320, 390, 768, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await signIn(page);
      await page.getByRole("radio", { name: "Split" }).click();
      await page.getByRole("button", { name: "Review and save" }).click();
      await expect(page.getByRole("heading", { name: "Changes to tallied.yml" })).toBeVisible();
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
    }
  });

  test("fits every width with a problem reading tallied.yml, its places listed", async ({ page }) => {
    const refused = TALLIED_YML.replace("timezone: America/New_York", "timezone: Mars/Olympus_Mons").replace(
      "exclude: [docs/**",
      'exclude: ["", "", docs/**',
    );
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await signIn(page, { body: refused });
      await expect(page.getByRole("alert")).toContainText("exclude › item 2");
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
    }
  });

  test("fits every width with a signed-in draft open", async ({ page }) => {
    for (const width of [320, 390, 768, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await signIn(page);
      await expect(draftStatus(page)).toHaveText(/No changes/);
      for (const name of SECTIONS) {
        await section(page, name).click();
        expect([width, name, await page.evaluate(overflowing)]).toEqual([width, name, []]);
      }
    }
  });

  test("fits every width from a phone to a desktop", async ({ page }) => {
    for (const width of [320, 390, 768, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/full/dashboard/#settings");
      for (const name of SECTIONS) {
        await section(page, name).click();
        expect([width, name, await page.evaluate(overflowing)]).toEqual([width, name, []]);
      }
    }
  });

  test("says so, rather than leaving a blank page, when Settings' script can't load", async ({ page }) => {
    await page.route(/\/dashboard\/(settings|controls)\.js(\?.*)?$/, (route) =>
      route.fulfill({ status: 404, body: "Not found" }),
    );
    await page.goto("/full/dashboard/#settings");
    await expect(page.getByRole("heading", { name: "Settings couldn't be loaded." })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("commits in the past year");
  });

  test("doesn't fetch Settings' script until Settings opens", async ({ page }) => {
    const scripts: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname.split("/").at(-1) ?? "");
    });
    await open(page, "full");
    expect(scripts).not.toContain("settings.js");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    expect(scripts).toContain("settings.js");
  });

  test("axe finds nothing signed in: Settings' every section, the waiting list, the Card studio and Help", async ({
    page,
  }) => {
    const asked = await signIn(page, { body: WITH_SECOND_SOURCE });
    await expect(draftStatus(page)).toHaveText(/No changes/);
    for (const name of SECTIONS) {
      await section(page, name).click();
      expect([name, await scan(page)]).toEqual([name, []]);
    }
    await expect.poll(() => asked.length).toBe(1);
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(approval(page)).toBeVisible();
    expect(["waiting", await scan(page)]).toEqual(["waiting", []]);
    await page.getByRole("link", { name: "Card studio" }).click();
    await expect(page.getByRole("heading", { name: "Card studio", level: 1 })).toBeVisible();
    expect(["studio", await scan(page)]).toEqual(["studio", []]);
    await page.getByRole("link", { name: "Help" }).click();
    await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
    // Signed in, Help's status strip reads the real tallied.yml and says when the site next publishes.
    await expect(page.getByRole("region", { name: "Your page right now" })).toContainText(/Next: /);
    expect(["help", await scan(page)]).toEqual(["help", []]);
  });

  /**
   * Tabs through the page from its top until focus comes back round, and returns each stop that shows no focus ring:
   * an outline at least 2px wide in a color that isn't transparent, on the element, or, for a box with no outline of
   * its own, on the field around it that draws one while it has focus (Help's search and the presets' search).
   */
  async function ringless(page: Page): Promise<string[]> {
    const missing: string[] = [];
    let first: string | undefined;
    for (let i = 0; i < 200; i++) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement) || el === document.body) return null;
        const ringed = (node: Element) => {
          const style = getComputedStyle(node);
          // Only the alpha: rgba(r, g, b, 0), or a slash form such as oklch(l c h / 0).
          const color = style.outlineColor;
          const clear = color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color) || /\/\s*0(\.0+)?\s*\)$/.test(color);
          return style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 2 && !clear;
        };
        const field = el.parentElement;
        const label = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
        const path: string[] = [];
        for (let node: Element | null = el; node !== null; node = node.parentElement) {
          path.push(`${node.tagName}${[...(node.parentElement?.children ?? [])].indexOf(node)}`);
        }
        return {
          key: path.join("<"),
          name: `${el.tagName.toLowerCase()} "${label}"`,
          ringed:
            ringed(el) ||
            (getComputedStyle(el).outlineStyle === "none" && field?.matches(":focus-within") === true && ringed(field)),
        };
      });
      if (stop === null) continue;
      if (stop.key === first) return missing;
      first ??= stop.key;
      if (!stop.ringed) missing.push(stop.name);
    }
    throw new Error("focus never came back round to the first stop");
  }

  test("every stop Tab reaches shows a focus ring, on every page", async ({ page }) => {
    for (const view of VIEWS) {
      await visit(page, "full", view);
      expect([view, await ringless(page)]).toEqual([view, []]);
    }
  });

  test("every stop Tab reaches shows a focus ring in Settings signed in", async ({ page }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    for (const name of SECTIONS) {
      await section(page, name).click();
      expect([name, await ringless(page)]).toEqual([name, []]);
    }
  });

  test("at 200% zoom nothing runs past the window and nothing scrolls sideways, on every page", async ({ page }) => {
    // A 1280 by 900 window at 200% zoom: half as many CSS pixels each way.
    await page.setViewportSize({ width: 640, height: 450 });
    for (const view of VIEWS) {
      await visit(page, "full", view);
      // The page clips sideways overflow (see overflowing), so this is a backstop should that clipping go.
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect([view, sideways, await page.evaluate(overflowing)]).toEqual([view, false, []]);
    }
  });

  /** The page's running animations and transitions, by kind and the element they move. */
  const running = (page: Page) =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .map((a) => {
          const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
          return `${a.constructor.name} on ${target?.tagName.toLowerCase() ?? "?"}.${target?.getAttribute("class") ?? ""}`;
        }),
    );

  test("with reduced motion, nothing on any page animates, even as focus and the pointer move", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const view of VIEWS) {
      await visit(page, "full", view);
      for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
      await page.mouse.move(200, 200);
      await page.mouse.move(600, 400);
      expect([view, await running(page)]).toEqual([view, []]);
    }
  });

  test("with reduced motion, the menus and the presets' popover open and close without moving", async ({ page }) => {
    // Wide, so the header's menus show their names, as a desktop's do.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit(page, "full", "studio");
    // Checked straight after each click, while a menu would still be growing in or fading out.
    // On a wide screen the presets' popover opens from All presets.
    for (const [name, opened] of [
      [/^Background:/, page.getByRole("menu", { name: "Background" })],
      [/^Theme:/, page.getByRole("menu", { name: "Theme" })],
      [/^All presets$/, page.getByRole("dialog", { name: "All presets" })],
    ] as const) {
      await page.getByRole("button", { name }).click();
      await expect(opened).toBeAttached();
      expect([String(name), "opening", await running(page)]).toEqual([String(name), "opening", []]);
      await page.keyboard.press("Escape");
      expect([String(name), "closing", await running(page)]).toEqual([String(name), "closing", []]);
    }
  });

  /**
   * The controls (buttons, links, tabs, switches, menu items, options and fields) shorter than 24px within `scope`: the
   * header and main by default, or an open menu or list, which opens in a layer of its own, WCAG 2.2's smallest target (2.5.8). Left out, as 2.5.8 exempts them: links in a sentence, and the presets
   * wheel's rows, which shrink as they turn away, since Previous preset, Next preset and All presets pick the same
   * presets at full size. axe lets a short target pass with room around it, so the height is checked too.
   */
  const short = (page: Page, scope = ":is(header, main)") =>
    page.evaluate(
      (scope) =>
        [
          ...document.querySelectorAll(
            `${scope} :is(button, a, input, select, textarea, [role=tab], [role=switch], [role=option], [role=menuitemradio])`,
          ),
        ]
          .filter((el) => !(el.matches("a") && el.closest("p") !== null))
          .filter((el) => el.closest(".sr-only, [role=listbox][aria-label=Presets]") === null)
          .map((el) => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 0 && box.height < 24)
          .map(
            ({ el, box }) =>
              `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${box.height}px`,
          ),
      scope,
    );

  test("on a wide screen, every control is at least 24px tall, on every page, in the header's menus and Schedule's pickers", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const view of VIEWS) {
      await visit(page, "full", view);
      expect([view, await short(page)]).toEqual([view, []]);
    }
    // The menus open in a layer of their own, outside the header and main.
    for (const name of ["Background", "Theme"]) {
      await page.getByRole("button", { name: new RegExp(`^${name}:`) }).click();
      await expect(page.getByRole("menu", { name }).getByRole("menuitemradio").first()).toBeVisible();
      expect([name, await short(page, `[role=menu][aria-label=${name}]`)]).toEqual([name, []]);
      await page.keyboard.press("Escape");
    }
    await page.goto("about:blank");
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    for (const name of SECTIONS) {
      await section(page, name).click();
      expect([name, await short(page)]).toEqual([name, []]);
    }
    // Schedule's list pickers open in a layer of their own too.
    await section(page, "Schedule").click();
    for (const name of ["Time zone", "Publishes from"]) {
      await page.getByRole("button", { name: new RegExp(`^${name}:`) }).click();
      await expect(page.getByRole("listbox").getByRole("option").first()).toBeVisible();
      expect([name, await short(page, `[role=listbox]`)]).toEqual([name, []]);
      await page.keyboard.press("Escape");
    }
  });
});

test.describe("Settings' marks and What strangers see", () => {
  /** What axe finds against WCAG 2.2 A and AA and its best practices, one line per rule. */
  async function axe(page: Page): Promise<string[]> {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    return result.violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0]?.target.join(" ") ?? ""}`);
  }
  const strangersPanel = (page: Page) => page.getByRole("tabpanel");
  /** The rows of What strangers see's open tab, each as its text. */
  const rowsOf = (page: Page) => strangersPanel(page).getByRole("listitem");

  test("marks a change on its control, says where it shows, and opens What strangers see from there", async ({
    page,
  }) => {
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    // Nothing changed, nothing marked, and Changes only says so.
    await expect(section(page, "What strangers see")).toContainText("0 changes");
    await section(page, "What strangers see").click();
    await page.getByRole("radio", { name: "Changes only" }).click();
    await expect(strangersPanel(page)).toContainText("No changes in your draft yet.");
    await page.getByRole("tab", { name: /^Cards/ }).click();
    await expect(strangersPanel(page)).toContainText("Your draft doesn't change the profile card.");
    await expect(strangersPanel(page).locator(".border-dashed")).toHaveCount(0);
    await section(page, "Sources").click();
    await expect(page.getByText("Shows less", { exact: true })).toHaveCount(0);
    const others = page.getByRole("switch", { name: "Count repos you don't own" });
    await others.click();
    await expect(page.getByText("Shows less", { exact: true })).toBeVisible();
    // The mark is read with the switch, and said once when it appears.
    await expect(others).toHaveAccessibleDescription("Shows less");
    await expect(
      page.getByRole("status").filter({ hasText: "Shows less: Count repos you don't own turned off" }),
    ).toHaveCount(1);
    await expect(section(page, "What strangers see")).toContainText("1 change");
    // Set apart by a line of its own: the button itself has no top border for its accent bar to meet.
    expect(await section(page, "What strangers see").evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px");
    // Each mark is 28px tall beside a pointer, as its Where it shows button is.
    const where = page.getByRole("button", { name: "Where it shows: Count repos you don't own" });
    for (const box of [await page.getByText("Shows less", { exact: true }).boundingBox(), await where.boundingBox()])
      expect(Math.round(box?.height ?? 0)).toBe(28);
    await where.press("Enter");
    const panel = page.getByRole("dialog", { name: "Where it shows: Count repos you don't own" });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Work in repos you don't own: Your PRs, reviews and issues");
    await expect(panel).toContainText("Not counted");
    await expect(panel).toContainText("Drops your work in repos you don't own");
    // Escape closes it and returns focus to its button.
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(where).toBeFocused();
    await where.click();
    await page.getByRole("button", { name: "Open What strangers see" }).click();
    await expect(section(page, "What strangers see")).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("region", { name: "What strangers see" })).toBeFocused();
    // Each tab counts its marked rows.
    for (const [name, count] of [
      ["Data file", "1 change"],
      ["Cards", "1 change"],
      ["Dashboard", "1 change"],
    ] as const)
      await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toHaveAccessibleName(`${name} ${count}`);
    const row = rowsOf(page).filter({ hasText: "Work in repos you don't own" });
    await expect(row).toContainText("Now: Your PRs, reviews and issues");
    await expect(row).toContainText("After you save: Not counted");
    await expect(row).toContainText("Shows less");
    // The Cards tab draws the profile card now and after you save, outlining the total the change reaches.
    await page.getByRole("tab", { name: /^Cards/ }).click();
    const preview = page.getByRole("region", { name: "The profile card, now and after you save" });
    await expect(preview.getByRole("figure")).toHaveCount(2);
    await expect(preview).toContainText("@octo-cat · past year");
    await expect(preview).toContainText(
      "Outlined: the total (Shows less), which your draft changes. The next run works out the new figures.",
    );
    // The outlined part is the total: the figure the now card shows first, in the Shows less color.
    const outlined = preview.getByRole("figure").nth(1).locator(".border-dashed");
    await expect(outlined).toHaveCount(1);
    await expect(outlined).toHaveClass(/border-chart-3/);
    // The caption describes the after card.
    await expect(preview.getByRole("figure").nth(1)).toHaveAccessibleDescription(/^Outlined: the total \(Shows less\)/);
    const total = await preview.getByRole("figure").first().locator(".type-figure-large").textContent();
    await expect(outlined).toHaveText(total ?? "");
    await expect(preview.getByRole("figure").first().locator(".border-dashed")).toHaveCount(0);
    await page.getByRole("tab", { name: /^Data file/ }).click();
    // Changes only leaves the marked rows.
    await page.getByRole("radio", { name: "Changes only" }).click();
    await expect(rowsOf(page)).toHaveCount(1);
    // The arrows move along the tabs from the open one, and End to the last.
    await page.getByRole("tab", { name: /^Data file/ }).press("ArrowRight");
    await expect(page.getByRole("tab", { name: /^Cards/ })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: /^Dashboard/ })).toBeFocused();
    await expect(rowsOf(page)).toHaveText([/Overview's figures/]);
    expect(problems).toEqual([]);
  });

  test("an excluded path taken off shows more, one added shows less, and the PR's text lists both by mark", async ({
    page,
  }) => {
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Advanced").click();
    await page.getByRole("button", { name: "Remove excluded path 1" }).click();
    await page.getByLabel("A path to exclude").fill("vendor/**");
    await page.getByRole("button", { name: "Add" }).click();
    for (const mark of ["Shows more, no approval", "Shows less"])
      await expect(page.getByRole("region", { name: "Advanced" }).getByText(mark, { exact: true })).toBeVisible();
    // The status line said only what the last edit newly gave: the path's Shows less, not the earlier Shows more.
    const said = page.getByRole("status").filter({ hasText: /^Shows/ });
    await expect(said).toHaveText("Shows less: Excluded paths: vendor/** added, its lines are left out.");
    // Typing in a path's field says nothing more: its mark is the same kind on every key.
    const field = page.getByLabel("Excluded path 1", { exact: true });
    await field.fill("");
    await field.pressSequentially("lib/**");
    await expect(field).toHaveValue("lib/**");
    await expect(said).toHaveCount(0);
    await expect(field).toHaveAccessibleDescription(/Shows less/);
    // The field for a new path changes nothing yet, so isn't described by the others' marks.
    await expect(page.getByLabel("A path to exclude")).toHaveAccessibleDescription("");
    await page.getByRole("button", { name: "Review and save" }).click();
    // Each change in words carries its mark, and each mark's meaning is said once below them.
    await expect(page.getByRole("tab", { name: /^Changes/ })).toHaveAttribute("aria-selected", "true");
    const summary = page.getByRole("region", { name: /changes$/ });
    const row = (path: string) => summary.getByRole("listitem").filter({ hasText: path });
    await expect(row("docs/**")).toContainText("Removed");
    await expect(row("docs/**")).toContainText("Shows more, no approval");
    await expect(row("docs/**")).not.toContainText("Shows less");
    await expect(row("vendor/**")).toContainText("Added");
    await expect(row("vendor/**")).toContainText("Shows less");
    await expect(row("vendor/**")).not.toContainText("Shows more");
    await expect(summary).toContainText("The next run publishes these without asking.");
    await expect(summary).toContainText("Past days' files keep what they published");
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    const body = String(asked.saves.find((call) => call.path === "/pulls")?.body?.body);
    expect(body).toContain("### Shows more on the next run\n\n- Excluded paths: `docs/**` taken off");
    expect(body).toContain("### Shows less on the next run\n\n- Excluded paths: `");
    expect(body).toContain("- Excluded paths: `vendor/**` added");
    expect(body).toContain("- Excluded paths: `lib/**` added");
    expect(body).not.toContain("Waits for approval");
  });

  test("Review and save's Changes tab puts each change's mark beside it, with Save beside Discard", async ({
    page,
  }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("switch", { name: "Count repos you don't own" }).click();
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("tab", { name: "Changes (1)" })).toHaveAttribute("aria-selected", "true");
    const summary = page.getByRole("region", { name: "1 change" });
    const row = summary.getByRole("listitem").filter({ hasText: "Count repos you don't own" });
    await expect(row).toContainText("Shows less");
    await expect(row).not.toContainText("Shows more");
    await expect(summary).toContainText("Past days' files keep what they published");
    // Save and Back to editing sit in the heading's row, with Discard, above the tabs.
    const save = page.getByRole("button", { name: "Save as pull request" });
    const discard = page.getByRole("button", { name: "Discard" });
    await expect(save).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "Review" });
    const top = async (button: typeof save) => (await button.boundingBox())?.y ?? Number.NaN;
    // On the same row as Discard, above the tabs.
    expect(Math.round(await top(save))).toBe(Math.round(await top(discard)));
    expect(await top(save)).toBeLessThan(await top(tabs));
    await expect(page.getByRole("button", { name: "Back to editing" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Discard" })).toBeVisible();
  });

  test("Privacy: the count turned on waits for approval, everywhere it shows, and in the PR's text", async ({
    page,
  }) => {
    const asked = await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Privacy").click();
    const count = page.getByRole("switch", { name: "Publish how many private repos" });
    await expect(count).not.toBeChecked();
    await expect(section(page, "Privacy")).toContainText("Count not published · rows: Everything");
    await count.click();
    await expect(section(page, "Privacy")).toContainText("Count published · rows: Everything");
    const privacy = page.getByRole("region", { name: "Privacy" });
    await expect(privacy.getByText("Waits for approval", { exact: true })).toBeVisible();
    await expect(count).toHaveAccessibleDescription("Waits for approval");
    await expect(
      page.getByRole("status").filter({ hasText: "Waits for approval: Publish how many private repos: turned on." }),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "Where it shows: Publish how many private repos" }).click();
    const panel = page.getByRole("dialog", { name: "Where it shows: Publish how many private repos" });
    await expect(panel).toContainText(/How many private repos: Not published\s*→\s*becomes Published/);
    await page.keyboard.press("Escape");
    // What strangers see marks the count's row in each output it reaches.
    await section(page, "What strangers see").click();
    const marked = rowsOf(page).filter({ hasText: "How many private repos" });
    await expect(marked).toContainText("After you save: Published");
    await expect(marked).toContainText("Waits for approval");
    // Review and save marks it on its own row, says what waiting means, and doesn't list it twice.
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("tab", { name: "Changes (1)" })).toBeVisible();
    const summary = page.getByRole("region", { name: "1 change" });
    await expect(summary.getByRole("listitem")).toHaveCount(1);
    await expect(summary.getByRole("listitem")).toContainText("Publish how many private repos");
    await expect(summary.getByRole("listitem")).toContainText("Waits for approval");
    await expect(summary).toContainText('"Approve waiting changes"');
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    const body = String(asked.saves.find((call) => call.path === "/pulls")?.body?.body);
    expect(body).toContain("### Waits for approval after merge\n\n- Publish how many private repos: turned on");
    const commit = asked.saves.find((call) => call.method === "PUT")?.body as { content: string };
    expect(Buffer.from(commit.content, "base64").toString("utf8")).toContain("showCount: true");
  });

  test("Privacy: the rows' level lowered shows less, read with its toggle, and Review names each project", async ({
    page,
  }) => {
    // tallied.yml with one anonymous row on the default level, and a site whose last publish approved it at Everything.
    const id = "R_kgDOanon01";
    await signIn(page, {
      body: `${TALLIED_YML}private:\n  anonymousRows:\n    - id: ${id}\n      number: 1\n`,
    });
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      await route.fulfill({
        json: { ...file, settings: { ...file.settings, anonymousRows: [{ id, number: 1, show: "everything" }] } },
      });
    });
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Privacy").click();
    const level = page.getByRole("radiogroup", { name: "Private projects show" });
    await level.getByRole("radio", { name: "Counts" }).click();
    await expect(level).toHaveAccessibleDescription("Shows less");
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: "1 change" });
    // The project's own row, inside the change's row.
    const project = summary.getByRole("listitem").filter({ hasText: "Private project 1:" }).last();
    await expect(project).toContainText("Private project 1: Everything to Counts, lowered");
    await expect(project).toContainText("Shows less");
    // Places only: never the row's node ID.
    expect(await page.locator("main").textContent()).not.toContain(id);
    // The nested list of projects passes axe.
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });

  test("Privacy: the rows' level, with no anonymous rows yet, changes the file but nothing shown", async ({ page }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Privacy").click();
    await expect(page.getByRole("radio", { name: "Everything" })).toBeChecked();
    await page.getByRole("radio", { name: "Counts" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    // No row follows it yet, so nothing strangers see changes, and it gets no mark.
    await expect(page.getByRole("region", { name: "Privacy" }).getByText(/^Shows|^Waits/)).toHaveCount(0);
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: "1 change" });
    await expect(summary).toContainText("Private projects showwas Everything→now Counts");
    await expect(summary).not.toContainText("Shows");
  });

  test("Privacy signed out says what the site publishes, with no control", async ({ page }) => {
    await onGithubIo(page);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await section(page, "Privacy").click();
    const privacy = page.getByRole("region", { name: "Privacy" });
    await expect(privacy).toContainText("Totals");
    await expect(privacy.getByText("Count not published", { exact: true })).toBeVisible();
    // The rows' default level isn't in tallied.json.
    await expect(privacy.getByText("Not published", { exact: true })).toHaveCount(1);
    await expect(section(page, "Privacy")).toContainText("Count not published");
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.getByRole("radio")).toHaveCount(0);
  });

  /**
   * A site whose last publish showed Private project 1 at `show`, with a day of 3 commits and 33 lines (its first public
   * repo's), and retired `retired`, under tallied.json.
   */
  async function publishedRows(page: Page, show: "counts" | "lines" | "everything", retired: readonly number[] = []) {
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const anonymous = { key: "r99", kind: "anonymous", name: "Private project 1" };
      const repos = [...file.repos.filter((repo: { kind: string }) => repo.kind !== "anonymous"), anonymous];
      const days = file.repoDays.filter((day: { repo: string }) => repos.some((repo) => repo.key === day.repo));
      await route.fulfill({
        json: {
          ...file,
          settings: { ...file.settings, anonymousRows: [{ id: ANON, number: 1, show }], retiredNumbers: retired },
          repos,
          repoDays: [...days, { ...days[0], repo: "r99", languages: [] }],
        },
      });
    });
  }
  const ANON = "R_kgDOanon01";
  const NEW_ROW = "R_kgDOnewrow";
  const ONE_ROW = `${TALLIED_YML}private:\n  anonymousRows:\n    - id: ${ANON}\n      number: 1\n`;
  const rowItem = (page: Page, name: string) =>
    page.getByRole("list", { name: "Anonymous rows" }).getByRole("listitem").filter({ hasText: name });

  test("Privacy: anonymous rows add by ID at the next number, set a level, remove with Restore, and save", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const asked = await signIn(page, { body: ONE_ROW });
    await publishedRows(page, "everything");
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Privacy").click();
    const privacy = page.getByRole("region", { name: "Privacy" });
    const one = rowItem(page, "Private project 1");
    await expect(one).toContainText(ANON);
    await expect(one).toContainText(/^Private project 1.*Published: .*shows Everything, the rows' default/);
    await expect(one.getByRole("radio", { name: "Default" })).toBeChecked();
    // The command lists the site's owner's private repos.
    await expect(privacy.getByRole("region", { name: "Find a private repo's ID" })).toContainText(
      "gh repo list octo-cat --visibility private",
    );
    // A name, then a repo that's already a row, are refused by the field, which says why.
    const field = page.getByRole("textbox", { name: "Add a private repo by its ID" });
    await expect(field).toHaveAccessibleDescription(/It becomes Private project 2: number 1 is taken or retired/);
    await field.fill("octo-cat/secret");
    await page.getByRole("button", { name: "Add row" }).click();
    await expect(page.getByRole("alert")).toHaveText(/^That isn't a repo's ID/);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await field.fill(ANON);
    await page.getByRole("button", { name: "Add row" }).click();
    await expect(page.getByRole("alert")).toHaveText("That repo is already Private project 1.");
    // The same refusal again is a new alert, so a screen reader reads it again.
    const first = await page.getByRole("alert").elementHandle();
    await page.getByRole("button", { name: "Add row" }).click();
    await expect.poll(() => first?.evaluate((element) => element.isConnected)).toBe(false);
    await expect(page.getByRole("alert")).toHaveText("That repo is already Private project 1.");
    await expect(draftStatus(page)).toHaveText(/No changes/);
    // A new repo becomes Private project 2, waiting for approval, and the field is ready for another.
    await field.fill(NEW_ROW);
    await page.getByRole("button", { name: "Add row" }).click();
    const two = rowItem(page, "Private project 2");
    await expect(two).toContainText("Waits for approval");
    await expect(two).toContainText("a new row");
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription(/It becomes Private project 3/);
    await expect(
      page.getByRole("status").filter({ hasText: "Waits for approval: Private project 2: a new anonymous row" }),
    ).toHaveCount(1);
    await two.getByRole("radio", { name: "Counts" }).click();
    await expect(two.getByRole("radiogroup", { name: "Private project 2 shows" })).toHaveAccessibleDescription(
      "Waits for approval",
    );
    // Removed, the published row stays struck through with Restore, which takes focus, and its number is retired.
    await one.getByRole("button", { name: "Remove Private project 1" }).click();
    await expect(one).toContainText("Shows less");
    await expect(one).toContainText("removed, 1 retired");
    await expect(one.getByRole("button", { name: "Restore Private project 1" })).toBeFocused();
    await expect(one.getByRole("button", { name: "Restore Private project 1" })).toHaveAccessibleDescription(
      /Shows less.*removed, 1 retired/,
    );
    await expect(privacy).toContainText("1 row · number 1 retired");
    await expect(field).toHaveAccessibleDescription(/It becomes Private project 3/);
    await one.getByRole("button", { name: "Restore Private project 1" }).click();
    await expect(one.getByRole("button", { name: "Remove Private project 1" })).toBeFocused();
    await expect(privacy).toContainText("2 rows");
    await one.getByRole("button", { name: "Remove Private project 1" }).click();
    // The rows and their controls pass axe.
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    // Review names each row by its number, never its ID.
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: /changes?$/ });
    await expect(summary).toContainText("Private project 2");
    await expect(summary).toContainText("Private project 1");
    await expect(summary).toContainText("Retired numbers");
    expect(await summary.textContent()).not.toMatch(/R_kgDO/);
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    const commit = asked.saves.find((call) => call.method === "PUT")?.body as { content: string };
    const saved = Buffer.from(commit.content, "base64").toString("utf8");
    expect(saved).toContain(`- id: ${NEW_ROW}\n      number: 2\n      show: counts`);
    expect(saved).not.toContain(ANON);
    expect(saved).toMatch(/retiredNumbers:\n\s+- 1/);
    const body = String(asked.saves.find((call) => call.path === "/pulls")?.body?.body);
    expect(body).toContain("Private project 2: a new anonymous row");
    expect(body).toContain("Private project 1: no longer shown");
    expect(body).not.toMatch(/R_kgDO/);
  });

  test("Privacy: the command to find an ID copies, or is selected where the browser can't copy", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await signIn(page, { body: ONE_ROW });
    await publishedRows(page, "everything");
    await page.reload();
    await section(page, "Privacy").click();
    const card = page.getByRole("region", { name: "Find a private repo's ID" });
    await card.getByRole("button", { name: "Copy" }).click();
    await expect(card.getByRole("status")).toHaveText("Copied the command.");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(
      `gh repo list octo-cat --visibility private --limit 1000 --json id,nameWithOwner --jq '.[] | .id + "  " + .nameWithOwner'`,
    );
    // No clipboard here: the command is selected instead, ready to copy by hand.
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.reload();
    await section(page, "Privacy").click();
    await card.getByRole("button", { name: "Copy" }).click();
    await expect(card.getByRole("status")).toHaveText(/command is selected/);
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(copied);
  });

  test("Privacy: a row's own level raised waits on that row, not on the rows' level", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: ONE_ROW.replace("      number: 1\n", "      number: 1\n      show: counts\n") });
    await publishedRows(page, "counts");
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Privacy").click();
    const own = rowItem(page, "Private project 1").getByRole("radiogroup", { name: "Private project 1 shows" });
    await own.getByRole("radio", { name: "Everything" }).click();
    await expect(own).toHaveAccessibleDescription("Waits for approval");
    await expect(page.getByRole("radiogroup", { name: "Private projects show" })).toHaveAccessibleDescription("");
  });

  test("Privacy signed out lists each row by number and what it shows, and the page holds no node ID", async ({
    page,
  }) => {
    await onGithubIo(page);
    await publishedRows(page, "lines", [3, 2]);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await section(page, "Privacy").click();
    const privacy = page.getByRole("region", { name: "Privacy" });
    await expect(rowItem(page, "Private project 1")).toContainText("3 commits · 33 lines changed · shows Lines");
    await expect(privacy).toContainText("1 row · numbers 2 and 3 retired");
    await expect(privacy).toContainText("Sign in to add or remove rows");
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Remove|^Restore/ })).toHaveCount(0);
    expect(await page.content()).not.toMatch(/R_kgDO|MDEw/);
  });

  test("Privacy on a phone: the rows fit, an ID already a row is refused, and the command folds away", async ({
    page,
  }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await signIn(page, { body: ONE_ROW });
      await publishedRows(page, "everything");
      await page.reload();
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await section(page, "Privacy").click();
      const field = page.getByRole("textbox", { name: "Add a private repo by its ID" });
      await field.fill(NEW_ROW);
      await page.getByRole("button", { name: "Add row" }).click();
      await field.fill(ANON);
      await page.getByRole("button", { name: "Add row" }).click();
      await expect(page.getByRole("alert")).toHaveText("That repo is already Private project 1.");
      const command = page.getByText("gh repo list octo-cat", { exact: false });
      await expect(command).toBeHidden();
      await page.getByText("How to find a repo's ID").click();
      await expect(command).toBeVisible();
      // Nothing is wider than the window.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const item of await page.getByRole("list", { name: "Anonymous rows" }).getByRole("listitem").all()) {
        const box = await item.boundingBox();
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      }
    }
  });

  test("Privacy: a tallied.yml that drops a number the last publish showed is a problem, and Save waits", async ({
    page,
  }) => {
    // The site published Private project 1, but tallied.yml no longer has it and doesn't retire its number.
    await signIn(page);
    await publishedRows(page, "everything");
    await page.reload();
    await expect(draftStatus(page)).toHaveText("Draft · 1 problem");
    await expect(page.getByRole("region", { name: "Problems and messages" })).toContainText(
      "is missing 1: an earlier publish showed that row",
    );
    await expect(page.getByRole("button", { name: "Review and save" })).toHaveCount(0);
  });

  /**
   * A site whose last publish named acme-org as an owner and one private repo, NAMED, by its name, with a day of the
   * first public repo's figures, under tallied.json.
   */
  async function publishedNames(page: Page) {
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const named = { key: "r98", kind: "named", name: "octo-cat/side-project" };
      return route.fulfill({
        json: {
          ...file,
          settings: { ...file.settings, namedOwners: ["acme-org"], namedRepos: [NAMED], firstReviewTimes: false },
          repos: [...file.repos, named],
          repoDays: [...file.repoDays, { ...file.repoDays[0], repo: "r98", languages: [] }],
        },
      });
    });
  }
  const NAMED = "R_kgDOnamed1";
  const NEW_NAMED = "R_kgDOnamed2";
  const NAMES_YML = `${TALLIED_YML}named:\n  owners: [acme-org]\n  repos: [${NAMED}]\nprivate:\n  anonymousRows:\n    - id: ${ANON}\n      number: 1\n`;
  const ACCOUNTS = { "octo-org": "Organization", "acme-org": "Organization" } as const;
  const nameItem = (page: Page, list: string, name: string) =>
    page.getByRole("list", { name: list }).getByRole("listitem").filter({ hasText: name });

  test("Names and reviews: an owner checked on GitHub, a private repo by its ID, first-review times, and save", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const asked = await signIn(page, { body: NAMES_YML, accounts: ACCOUNTS });
    // The published names and Private project 1 together, so the anonymous row can be refused as a named repo.
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const repos = [
        ...file.repos.filter((repo: { kind: string }) => repo.kind !== "anonymous"),
        { key: "r99", kind: "anonymous", name: "Private project 1" },
        { key: "r98", kind: "named", name: "octo-cat/side-project" },
      ];
      return route.fulfill({
        json: {
          ...file,
          settings: {
            ...file.settings,
            namedOwners: ["acme-org"],
            namedRepos: [NAMED],
            anonymousRows: [{ id: ANON, number: 1, show: "everything" }],
          },
          repos,
          repoDays: [...file.repoDays, { ...file.repoDays[0], repo: "r98", languages: [] }],
        },
      });
    });
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Names and reviews").click();
    await expect(nameItem(page, "Owners shown by name", "acme-org")).toContainText("Published:");
    await expect(nameItem(page, "Private repos shown by name", NAMED)).toBeVisible();
    await expect(page.getByRole("list", { name: "Named by the last publish" })).toHaveText("octo-cat/side-project");
    // A login GitHub doesn't know is said under the field once typing pauses, and refused.
    const owner = page.getByRole("textbox", { name: "Add an owner by login" });
    await owner.fill("nobody-here");
    await expect(owner).toHaveAccessibleDescription("No GitHub account is named nobody-here.");
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(page.getByRole("alert")).toHaveText("No GitHub account is named nobody-here.");
    // The site's own account is refused before GitHub is asked.
    await owner.fill("octo-cat");
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(page.getByRole("alert")).toHaveText(/^That's this site's own account/);
    expect(asked.lookups.map((call) => call.login)).not.toContain("octo-cat");
    // An organization GitHub finds is added, waiting for approval, and the field is ready for another.
    await owner.fill("octo-org");
    await expect(owner).toHaveAccessibleDescription(/^octo-org is an organization on GitHub/);
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(nameItem(page, "Owners shown by name", "octo-org")).toContainText("Waits for approval");
    await expect(owner).toHaveValue("");
    await expect(owner).toBeFocused();
    // Each pause asked once, with the sign-in token, and the site's own login never.
    expect(asked.lookups.map((call) => call.login)).toEqual(["nobody-here", "octo-org"]);
    expect(asked.lookups.every((call) => call.auth === `Bearer ${TOKEN}`)).toBe(true);
    // A private repo by its ID: an anonymous row is refused; a new one waits for approval.
    const repo = page.getByRole("textbox", { name: "Add a private repo by its ID" });
    await repo.fill(ANON);
    await page.getByRole("button", { name: "Add repo" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "That repo is Private project 1, an anonymous row. A repo is either named or anonymous.",
    );
    await repo.fill(NEW_NAMED);
    await page.getByRole("button", { name: "Add repo" }).click();
    await expect(nameItem(page, "Private repos shown by name", NEW_NAMED)).toContainText("Waits for approval");
    await expect(repo).toBeFocused();
    // Taking a published owner off shows less, said once.
    await nameItem(page, "Owners shown by name", "acme-org").getByRole("button", { name: "Remove acme-org" }).click();
    await expect(nameItem(page, "Owners shown by name", "acme-org")).toHaveCount(0);
    await expect(owner).toBeFocused();
    await expect(
      page.getByRole("status").filter({ hasText: "Shows less: Owners shown by name, owner 1: taken off" }),
    ).toHaveCount(1);
    // First-review times turned on waits for approval.
    const times = page.getByRole("switch", { name: "Publish first-review times" });
    await times.click();
    await expect(times).toHaveAccessibleDescription("Waits for approval");
    await expect(section(page, "Names and reviews")).toContainText("1 owner · 2 repos · review times: On");
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    // What strangers see counts the new owner and repo.
    await section(page, "What strangers see").click();
    await expect(page.getByRole("tabpanel")).toContainText("1 new owner added, 1 owner taken off");
    await expect(page.getByRole("tabpanel")).toContainText("2 private repos you named");
    // Review lists owners by login, named repos by place, and no ID; Save's PR text names places only.
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: /changes?$/ });
    await expect(summary).toContainText("Owner shown by name");
    await expect(summary).toContainText("octo-org");
    await expect(summary).toContainText("Private repo shown by name");
    await expect(summary).toContainText("Publish first-review times");
    expect(await summary.textContent()).not.toMatch(/R_kgDO/);
    await page.getByRole("button", { name: "Save as pull request" }).click();
    await expect(page.getByText("Saved as a pull request.")).toBeVisible();
    const commit = asked.saves.find((call) => call.method === "PUT")?.body as { content: string };
    const saved = Buffer.from(commit.content, "base64").toString("utf8");
    expect(saved).toMatch(/owners:\s*\[?\s*-?\s*octo-org/);
    expect(saved).not.toContain("acme-org");
    expect(saved).toContain(NEW_NAMED);
    expect(saved).toContain("firstReviewTimes: true");
    const body = String(asked.saves.find((call) => call.path === "/pulls")?.body?.body);
    expect(body).toContain("Owners shown by name, owner 1: a new owner");
    expect(body).toContain("Private repos shown by name, repo 2: a new one");
    expect(body).toContain("Publish first-review times: turned on");
    expect(body).not.toMatch(/R_kgDO|octo-org|acme-org/);
  });

  test("Names and reviews: GitHub is asked once typing pauses, and Add waits for its answer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const asked = await signIn(page, {
      body: NAMES_YML,
      accounts: { ...ACCOUNTS, "slow-org": "Organization", "down-org": 503 },
      accountWait: held,
    });
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Names and reviews").click();
    const owner = page.getByRole("textbox", { name: "Add an owner by login" });
    const status = page.locator("form").filter({ has: owner }).getByRole("status");
    // Typed key by key: nothing said and nothing asked until the pause.
    // The page's clock also runs in real time, so the check before the pause leaves room for a slow machine.
    await page.clock.install();
    await owner.pressSequentially("octo-org");
    await page.clock.runFor(200);
    await expect(status).toHaveText("");
    expect(asked.lookups).toEqual([]);
    await page.clock.runFor(200);
    await expect(status).toHaveText("Checking octo-org on GitHub…");
    await expect.poll(() => asked.lookups.map((call) => call.login)).toEqual(["octo-org"]);
    // Add pressed while GitHub is still answering waits for that answer, without asking again.
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(status).toHaveText("Checking octo-org on GitHub…");
    // Held while Add waits, so what's added is what was typed.
    await expect(owner).toHaveAttribute("readonly");
    await expect(nameItem(page, "Owners shown by name", "octo-org")).toHaveCount(0);
    release();
    await expect(nameItem(page, "Owners shown by name", "octo-org")).toContainText("Waits for approval");
    await expect(nameItem(page, "Owners shown by name", "octo-org")).toHaveCount(1);
    expect(asked.lookups.map((call) => call.login)).toEqual(["octo-org"]);
    // Add pressed before the pause asks GitHub at once, and refuses a login it finds no account for.
    await owner.fill("nobody-here");
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(page.getByRole("alert")).toHaveText("No GitHub account is named nobody-here.");
    // Asked once, by Add, even after the pause ends.
    await page.clock.runFor(400);
    expect(asked.lookups.filter((call) => call.login === "nobody-here")).toHaveLength(1);
    // A login GitHub can't answer about says so, and can still be added.
    await owner.fill("down-org");
    await page.clock.runFor(400);
    await expect(status).toHaveText(
      "GitHub answered 503 when asked about it. You can still add it: a new owner waits for a run you approve.",
    );
    await page.getByRole("button", { name: "Add owner" }).click();
    await expect(nameItem(page, "Owners shown by name", "down-org")).toContainText("Waits for approval");
    // Add went by the answer the line already showed.
    expect(asked.lookups.filter((call) => call.login === "down-org")).toHaveLength(1);
  });

  test("Names and reviews signed out shows owners by login and named repos by name, and no node ID", async ({
    page,
  }) => {
    await onGithubIo(page);
    await publishedNames(page);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await section(page, "Names and reviews").click();
    const names = page.getByRole("region", { name: "Names and reviews" });
    await expect(nameItem(page, "Owners shown by name", "acme-org")).toContainText("public repo");
    await expect(nameItem(page, "Private repos shown by name", "octo-cat/side-project")).toContainText("commit");
    await expect(names).toContainText("Off");
    await expect(names).toContainText("Sign in to change names");
    await expect(section(page, "Names and reviews")).toContainText("1 owner · review times: Off");
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
    expect(await page.content()).not.toMatch(/R_kgDO|MDEw/);
  });

  test("Names and reviews on a phone: the lists fit, and a login or an ID that can't be added is refused", async ({
    page,
  }) => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await signIn(page, { body: NAMES_YML, accounts: ACCOUNTS });
      await publishedNames(page);
      await page.reload();
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await section(page, "Names and reviews").click();
      const owner = page.getByRole("textbox", { name: "Add an owner by login" });
      await owner.fill("acme-org");
      await page.getByRole("button", { name: "Add owner" }).click();
      await expect(page.getByRole("alert")).toHaveText("acme-org is already listed.");
      const repo = page.getByRole("textbox", { name: "Add a private repo by its ID" });
      await repo.fill(NEW_NAMED);
      await page.getByRole("button", { name: "Add repo" }).click();
      await repo.fill("octo-cat/secret");
      await page.getByRole("button", { name: "Add repo" }).click();
      // Each field keeps its own refusal until it's typed in again.
      await expect(page.getByRole("alert").filter({ hasText: /^That isn't a repo's ID/ })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "acme-org is already listed." })).toBeVisible();
      await expect(nameItem(page, "Private repos shown by name", NEW_NAMED)).toBeVisible();
      await page.getByRole("switch", { name: "Publish first-review times" }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const list of ["Owners shown by name", "Private repos shown by name"])
        for (const item of await page.getByRole("list", { name: list }).getByRole("listitem").all()) {
          const box = await item.boundingBox();
          expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
        }
    }
  });

  test("on a phone, Where it shows is a sheet that keeps focus until Done", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("switch", { name: "Count repos you don't own" }).click();
    const where = page.getByRole("button", { name: "Where it shows: Count repos you don't own" });
    await where.click();
    const sheet = page.getByRole("dialog", { name: "Where it shows: Count repos you don't own" });
    await expect(sheet).toBeVisible();
    // It sits at the window's foot, and inside it.
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox();
        return [Math.round((box?.y ?? 0) + (box?.height ?? 0)), (box?.width ?? 0) <= 390];
      })
      .toEqual([844, true]);
    // Tab stays in the sheet.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      expect(await sheet.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    }
    expect(["sheet", await axe(page)]).toEqual(["sheet", []]);
    // Done reaches the touch height on a phone, as Where it shows does.
    expect(
      Math.round((await sheet.getByRole("button", { name: "Done" }).boundingBox())?.height ?? 0),
    ).toBeGreaterThanOrEqual(44);
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(where).toBeFocused();
    // Where it shows reaches the touch height on a phone.
    expect(Math.round((await where.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
    // Open What strangers see from the sheet: the sheet goes, and focus goes to the section.
    await where.click();
    await sheet.getByRole("button", { name: "Open What strangers see" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("region", { name: "What strangers see" })).toBeFocused();
  });

  test("with reduced motion, the sheet appears and goes without sliding", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("switch", { name: "Count repos you don't own" }).click();
    await page.getByRole("button", { name: "Where it shows: Count repos you don't own" }).click();
    const sheet = page.getByRole("dialog", { name: "Where it shows: Count repos you don't own" });
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("signed out, What strangers see is read-only, says whose page it is, and holds no node ID", async ({ page }) => {
    await onGithubIo(page);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await section(page, "What strangers see").click();
    const region = page.getByRole("region", { name: "What strangers see" });
    await expect(region).toContainText("This is what @octo-cat's page publishes. Only @octo-cat can change it.");
    await expect(region.getByText("After you save")).toHaveCount(0);
    await expect(section(page, "What strangers see")).toContainText("Read-only");
    await expect(page.getByRole("radio", { name: "Changes only" })).toHaveCount(0);
    await expect(rowsOf(page).filter({ hasText: "How many private repos" })).toContainText("Not published");
    // tallied.yml's own settings aren't published, so they aren't listed.
    await expect(rowsOf(page).filter({ hasText: "Work in repos you don't own" })).toHaveCount(0);
    for (const name of ["Data file", "Cards", "Dashboard"]) {
      await page.getByRole("tab", { name }).click();
      // No draft, so no "After you save" profile card on the Cards tab.
      await expect(region.getByRole("region", { name: "The profile card, now and after you save" })).toHaveCount(0);
      expect(await region.textContent()).not.toMatch(/R_kgDO|MDEw/);
      expect(await region.evaluate((element) => element.innerHTML)).not.toMatch(/R_kgDO|MDEw/);
    }
    await expect(region.getByText("Never published")).toBeVisible();
  });

  test("signed in, Show hides the profile card's preview with the rows the visibility change doesn't touch", async ({
    page,
  }) => {
    await signIn(page);
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      await route.fulfill({ json: { ...file, visibility: { madePublic: [], madePrivate: 1 } } });
    });
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "What strangers see").click();
    await page.getByRole("tab", { name: /^Cards/ }).click();
    const preview = page.getByRole("region", { name: "The profile card, now and after you save" });
    await expect(preview).toBeVisible();
    await page.getByRole("button", { name: "Show only the rows it touches" }).click();
    await expect(preview).toHaveCount(0);
    await expect(strangersPanel(page)).toContainText("No rows here show that change.");
  });

  test("says when a repo changed visibility, signed out too, and Show filters to the rows it touches", async ({
    page,
  }) => {
    await onGithubIo(page);
    // The full site's file, with one repo made public and one made private since the last publish.
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      await route.fulfill({
        json: { ...file, visibility: { madePublic: [{ number: 2, name: "octo-cat/widget" }], madePrivate: 1 } },
      });
    });
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await section(page, "What strangers see").click();
    const line = page.getByText(/^1 repo went public since the last publish/);
    await expect(line).toHaveText(
      "1 repo went public since the last publish: Private project 2 is now octo-cat/widget, and older files can link the two. 1 repo went private.",
    );
    const show = page.getByRole("button", { name: "Show only the rows it touches" });
    await expect(show).toHaveAttribute("aria-pressed", "false");
    await show.click();
    await expect(show).toHaveAttribute("aria-pressed", "true");
    await expect(rowsOf(page)).toHaveText([/^Repos by name/]);
    // On a phone, the toggle reaches the touch height.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(Math.round((await show.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await page.setViewportSize({ width: 1280, height: 720 });
    // The cards have no row it touches.
    await page.getByRole("tab", { name: "Cards" }).click();
    await expect(strangersPanel(page)).toContainText("No rows here show that change.");
    await page.getByRole("tab", { name: "Dashboard" }).click();
    await expect(rowsOf(page)).toHaveText([/^Private project rows/]);
    expect(await axe(page)).toEqual([]);
  });

  for (const scheme of ["dark", "light"] as const) {
    test(`axe finds nothing in What strangers see and on a marked control, ${scheme}, at the smallest fitted window`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 864, height: 600 });
      await signIn(page);
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await page.getByRole("switch", { name: "Count repos you don't own" }).click();
      await expect(page.getByText("Shows less", { exact: true })).toBeVisible();
      expect(["marked", await axe(page)]).toEqual(["marked", []]);
      await page.getByRole("button", { name: "Where it shows: Count repos you don't own" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(["where it shows", await axe(page)]).toEqual(["where it shows", []]);
      await page.keyboard.press("Escape");
      await section(page, "What strangers see").click();
      for (const name of ["Data file", "Cards", "Dashboard"]) {
        const tab = page.getByRole("tab", { name: new RegExp(`^${name}`) });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        expect([name, await axe(page)]).toEqual([name, []]);
      }
      await page.getByRole("radio", { name: "Changes only" }).click();
      await expect(rowsOf(page)).toHaveCount(1);
      expect(["changes only", await axe(page)]).toEqual(["changes only", []]);
      // The Waits for approval mark, on Privacy's count, and its Where it shows.
      await section(page, "Privacy").click();
      await page.getByRole("switch", { name: "Publish how many private repos" }).click();
      await expect(page.getByText("Waits for approval", { exact: true })).toBeVisible();
      expect(["waits", await axe(page)]).toEqual(["waits", []]);
      await page.getByRole("button", { name: "Where it shows: Publish how many private repos" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(["waits, where it shows", await axe(page)]).toEqual(["waits, where it shows", []]);
    });
  }

  for (const scheme of ["dark", "light"] as const) {
    test(`axe finds nothing in What strangers see on a phone, ${scheme}, with a mark`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 390, height: 844 });
      await signIn(page);
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await page.getByRole("switch", { name: "Count repos you don't own" }).click();
      await expect(page.getByText("Shows less", { exact: true })).toBeVisible();
      await section(page, "What strangers see").click();
      for (const name of ["Data file", "Cards", "Dashboard"]) {
        const tab = page.getByRole("tab", { name: new RegExp(`^${name}`) });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        expect([name, await axe(page)]).toEqual([name, []]);
      }
      await page.getByRole("radio", { name: "Changes only" }).click();
      await expect(rowsOf(page)).toHaveCount(1);
      expect(["changes only", await axe(page)]).toEqual(["changes only", []]);
    });
  }

  test("nothing runs past the window, from a phone to a desktop, with marks and a long path", async ({ page }) => {
    const long = `${"generated-fixtures/".repeat(6)}**`;
    for (const width of [320, 390, 768, 864, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page);
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await page.getByRole("switch", { name: "Count repos you don't own" }).click();
      await section(page, "Advanced").click();
      await page.getByRole("button", { name: "Remove excluded path 1" }).click();
      await page.getByLabel("A path to exclude").fill(long);
      await page.getByRole("button", { name: "Add" }).click();
      await expect(page.getByText("Shows more, no approval", { exact: true })).toBeVisible();
      expect([width, "Advanced", await page.evaluate(overflowing)]).toEqual([width, "Advanced", []]);
      await section(page, "What strangers see").click();
      for (const name of ["Data file", "Cards", "Dashboard"]) {
        await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
        expect([width, name, await page.evaluate(overflowing)]).toEqual([width, name, []]);
      }
      if (width >= 864) {
        // Past the wide breakpoint each row's cells line up under the header's labels: the first column, and the Mark
        // column with its chip.
        const lefts = await strangersPanel(page).evaluate((panel) => {
          const header = panel.querySelector("[aria-hidden=true].col-span-full");
          const row = [...panel.querySelectorAll("li")].find((li) => li.querySelector("span.rounded-full"));
          const left = (el: Element | null | undefined) => Math.round(el?.getBoundingClientRect().left ?? -1);
          return {
            found: header !== null && row !== undefined,
            pairs: [
              [left(header?.children[0]), left(row?.children[0])],
              [left(header?.children[3]), left(row?.lastElementChild)],
            ],
          };
        });
        // The header and a marked row were found, so the comparison compares something.
        expect([width, lefts.found]).toEqual([width, true]);
        for (const [label, cell] of lefts.pairs) expect([width, cell]).toEqual([width, label]);
      }
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });
});

test.describe("Settings' Languages", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  /** Twelve languages, largest first, each day's lines by its weight; Lua hidden, and Perl, which the year doesn't have. */
  const WEIGHTS: readonly [string, number][] = [
    ["TypeScript", 400],
    ["Rust", 170],
    ["Go", 120],
    ["Python", 90],
    ["Shell", 60],
    ["CSS", 50],
    ["HTML", 40],
    ["Dockerfile", 20],
    ["Makefile", 8],
    ["SQL", 7],
    ["Lua", 5],
    ["Nix", 3],
  ];
  const LANGUAGES_YML = `${TALLIED_YML}languages:\n  hide: [Perl, Lua]\n`;

  /** The full site's data file, with the year's lines in the twelve languages, every day and group alike. */
  async function manyLanguages(page: Page) {
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const languages = WEIGHTS.map(([name, lines]) => ({ name, added: lines, removed: 0 }));
      return route.fulfill({
        json: { ...file, days: file.days.map((row: Record<string, unknown>) => ({ ...row, languages })) },
      });
    });
  }

  const show = (page: Page, name: string) => page.getByRole("checkbox", { name: `Show ${name}`, exact: true });
  const preview = (page: Page) => page.getByRole("list", { name: "Your cards will name" });

  test("signed out: what the cards name, as cards/look.json says, read-only", async ({ page }) => {
    const problems = watch(page);
    await onGithubIo(page);
    await manyLanguages(page);
    // The published card settings hide Rust, which the list then leaves out, as the cards and the dashboard do.
    await page.route(`${GITHUB_IO}/cards/look.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/cards/look.json" });
      const look = await response.json();
      return route.fulfill({ json: { ...look, languages: { ...look.languages, hide: ["Rust"] } } });
    });
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(section(page, "Languages")).toContainText("up to 4 named · 1 hidden");
    await section(page, "Languages").click();
    await expect(page.getByText(/up to 4, each at least 1% of lines changed/)).toBeVisible();
    const listed = page.getByRole("list", { name: "Languages" }).getByRole("listitem");
    await expect(listed).toHaveCount(10);
    await expect(listed.filter({ hasText: "Rust" })).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByText("Sign in to change languages")).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("signed out, without cards/look.json, says it isn't published", async ({ page }) => {
    await onGithubIo(page);
    await page.route(`${GITHUB_IO}/cards/look.json`, (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(section(page, "Languages")).toContainText("Not published");
    await section(page, "Languages").click();
    await expect(page.getByText("Not published: The card settings aren't published yet.")).toBeVisible();
  });

  test("hides a language, shows one again, moves the numbers, and lists it all in Review and save", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const problems = watch(page);
    await signIn(page, { body: LANGUAGES_YML });
    await manyLanguages(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Languages").click();
    // The top ten, each ticked while the cards may name it; the cards name four and Other.
    await expect(page.getByRole("list", { name: "Languages shown" }).getByRole("listitem")).toHaveCount(10);
    await expect(show(page, "TypeScript")).toBeChecked();
    await expect(preview(page)).toHaveText(["TypeScript", "Rust", "Go", "Python", "Other"].join(""));
    await expect(page.getByText("Past the 4 languages the cards name, so it counts in Other").first()).toBeVisible();
    // Show all lists the rest.
    await page.getByRole("button", { name: "Show all 12 languages" }).click();
    await expect(show(page, "Nix")).toBeVisible();
    await expect(page.getByRole("button", { name: "Show the top 10" })).toHaveAttribute("aria-expanded", "true");
    // Lua, hidden as opened, says so; ticked again, it shows more.
    await expect(section(page, "Languages")).toContainText("2 hidden");
    await expect(show(page, "Lua")).not.toBeChecked();
    await expect(page.getByRole("listitem").filter({ hasText: "Lua" })).toContainText(
      "Hidden on cards and the dashboard · still listed in the data file",
    );
    await show(page, "Lua").check();
    await expect(show(page, "Lua")).toBeChecked();
    await expect(show(page, "Lua")).toHaveAccessibleDescription(/Shows more/);
    await page.getByRole("button", { name: "Show the top 10" }).click();
    await expect(page.getByRole("list", { name: "Languages shown" }).getByRole("listitem")).toHaveCount(10);
    // Hiding Rust shows less, and Shell moves up.
    await show(page, "Rust").uncheck();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await expect(show(page, "Rust")).not.toBeChecked();
    await expect(show(page, "Rust")).toHaveAccessibleDescription(/Shows less/);
    await expect(preview(page)).toHaveText(["TypeScript", "Go", "Python", "Shell", "Other"].join(""));
    await expect(page.getByText("Rust hidden, so Shell moves up.", { exact: false })).toBeVisible();
    // Perl, hidden but not in the year, is listed apart; Stop hiding takes it off, which shows more.
    const elsewhere = page.getByRole("list", { name: "Hidden, not in your last publish" });
    await expect(elsewhere).toHaveText(/Perl/);
    await page.getByRole("button", { name: "Stop hiding Perl" }).click();
    await expect(elsewhere).toHaveCount(0);
    // Its row went with it, so focus moved on to the preview.
    await expect(page.getByRole("region", { name: "Preview" })).toBeFocused();
    // A number the field doesn't take is said under it; one past the cards' room names no more, so no mark.
    const top = page.getByRole("textbox", { name: "Languages before Other" });
    // Cleared to type another number, it says nothing until focus leaves it.
    await top.fill("");
    await expect(top).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await top.blur();
    await expect(page.getByRole("alert")).toHaveText("Type a whole number from 3 to 8.");
    await top.fill("five");
    await expect(page.getByRole("alert")).toHaveText("Type a whole number from 3 to 8.");
    await expect(top).toHaveAccessibleDescription(/How many the cards name before the rest go to Other/);
    await top.fill("8");
    await expect(top).toHaveAttribute("aria-invalid", "false");
    await expect(top).not.toHaveAccessibleDescription(/Shows (more|less)/);
    // One the field reads but the run refuses is the draft's problem.
    await top.fill("9");
    await expect(page.getByRole("region", { name: "Problems and messages" })).toContainText("top");
    await top.fill("8");
    const share = page.getByRole("textbox", { name: "Smallest share named" });
    await share.fill("2%");
    await expect(share).toHaveAccessibleDescription(/Shows less/);
    // A share the run refuses is the draft's problem, named in the box above.
    await share.fill("30");
    await expect(page.getByRole("region", { name: "Problems and messages" })).toContainText("minShare");
    await expect(share).toHaveAttribute("aria-invalid", "true");
    await expect(share).toHaveAccessibleDescription(/The run would refuse this number/);
    await share.fill("2");
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: /changes?$/ });
    for (const words of ["Languages before Other", "Smallest share named", "Hidden language", "Rust", "Perl", "2%"]) {
      await expect(summary).toContainText(words);
    }
    expect(problems).toEqual([]);
  });

  test("Undo puts a hidden language back and the field takes the draft's number again", async ({ page }) => {
    await signIn(page, { body: LANGUAGES_YML });
    await manyLanguages(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Languages").click();
    const top = page.getByRole("textbox", { name: "Languages before Other" });
    await top.fill("3");
    await expect(top).toHaveAccessibleDescription(/Shows less/);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(top).toHaveValue("5");
    await show(page, "Go").uncheck();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(show(page, "Go")).toBeChecked();
    await expect(draftStatus(page)).toHaveText(/No changes/);
  });

  test("with no lines in any language yet, says so, with nothing to tick", async ({ page }) => {
    await signIn(page, { body: LANGUAGES_YML });
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const none = (row: Record<string, unknown>) => ({ ...row, languages: [] });
      return route.fulfill({ json: { ...file, days: file.days.map(none), repoDays: file.repoDays.map(none) } });
    });
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Languages").click();
    await expect(page.getByText("Your last publish has no lines in any language yet.")).toBeVisible();
    await expect(page.getByText("No languages yet.")).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Show all/ })).toHaveCount(0);
  });

  test("nothing runs past the window, from a phone to a desktop, with a mark and every language listed", async ({
    page,
  }) => {
    for (const width of [320, 390, 768, 864, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, { body: LANGUAGES_YML });
      await manyLanguages(page);
      await page.reload();
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await section(page, "Languages").click();
      await page.getByRole("button", { name: "Show all 12 languages" }).click();
      await show(page, "Shell").uncheck();
      await page.getByRole("textbox", { name: "Smallest share named" }).fill("abc");
      await expect(page.getByRole("alert")).toBeVisible();
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  for (const scheme of ["dark", "light"] as const) {
    test(`axe finds nothing in Languages on a phone and a desktop, ${scheme}, with marks`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await signIn(page, { body: LANGUAGES_YML });
        await manyLanguages(page);
        await page.reload();
        await expect(draftStatus(page)).toHaveText(/No changes/);
        await section(page, "Languages").click();
        const scan = async (state: string) => {
          const result = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
            .analyze();
          const found = result.violations.map(
            (v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0]?.target.join(" ") ?? ""}`,
          );
          expect([width, state, found]).toEqual([width, state, []]);
        };
        // With a hidden language the year doesn't have, every language listed, marks, and a field it can't read.
        await expect(page.getByRole("list", { name: "Hidden, not in your last publish" })).toBeVisible();
        await scan("as opened");
        await page.getByRole("button", { name: "Show all 12 languages" }).click();
        await show(page, "Rust").uncheck();
        await show(page, "Lua").check();
        await expect(show(page, "Rust")).toHaveAccessibleDescription(/Shows less/);
        await page.getByRole("textbox", { name: "Smallest share named" }).fill("abc");
        await expect(page.getByRole("alert")).toBeVisible();
        await scan("marked");
        await page.getByRole("button", { name: "Stop hiding Perl" }).click();
        await scan("after Stop hiding");
        await page.goto("about:blank");
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  }
});

test.describe("Settings' Groups", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  const CLIENT_ID = "R_kgDOclient1";
  const GROUPS_YML = `${TALLIED_YML}groups:
  - label: All
    sources: [s1]
  - label: Open source
    repos: [octo-cat/site]
  - label: Client
    repos: [${CLIENT_ID}]
  - label: Side project
    sources: [s1]
cards:
  scoped:
    - { card: profile, group: Client }
`;

  /** The full site's data file with four groups, Client approved with one private repo, and Side project held. */
  async function withGroups(page: Page) {
    await page.route(`${GITHUB_IO}/tallied.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/tallied.json" });
      const file = await response.json();
      const all = file.days.filter((row: { group: string | null }) => row.group === null);
      const as = (group: string) => all.map((row: object) => ({ ...row, group }));
      return route.fulfill({
        json: {
          ...file,
          heldGroups: ["Side project"],
          settings: {
            ...file.settings,
            groups: [{ label: "All" }, { label: "Open source" }, { label: "Client" }, { label: "Side project" }],
            privateGroups: [{ label: "Client", fingerprint: "a".repeat(16) }],
          },
          days: [...all, ...as("All"), ...as("Open source"), ...as("Client")],
        },
      });
    });
  }

  /** GitHub's answers about repos by name: acme/kit public, acme/secret private, anything else not found. */
  async function repoAnswers(page: Page) {
    const asked: string[] = [];
    await page.route("https://api.github.com/repos/acme/**", async (route) => {
      const name = route.request().url().slice("https://api.github.com/repos/".length);
      asked.push(name);
      if (name === "acme/kit") return route.fulfill({ json: { private: false } });
      if (name === "acme/secret") return route.fulfill({ json: { private: true } });
      if (name === "acme/busy") return route.fulfill({ status: 503, body: "" });
      if (name === "acme/offline") return route.abort();
      return route.fulfill({ status: 404, json: { message: "Not Found" } });
    });
    return asked;
  }

  const item = (page: Page, label: string) =>
    page.getByRole("list", { name: "Your groups" }).getByRole("button", { name: new RegExp(`^${label}`) });
  /** The selected group's panel, named by its heading. */
  const panel = (page: Page) => page.locator("section[tabindex='-1']");

  test("signed out: each group's label and commits, a held one said, and the Overview names it", async ({ page }) => {
    const problems = watch(page);
    await onGithubIo(page);
    await withGroups(page);
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(page.getByRole("status")).toHaveText("Published settings · read-only");
    await expect(section(page, "Groups")).toContainText("4 groups");
    await section(page, "Groups").click();
    const groups = page.getByRole("list", { name: "Groups" }).getByRole("listitem");
    await expect(groups).toHaveCount(4);
    await expect(groups.filter({ hasText: "Side project" })).toContainText(
      "No figures published yet: it waits for the owner's approval",
    );
    await expect(groups.filter({ hasText: "Open source" })).toContainText(/\d+ commits?/);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByText(CLIENT_ID)).toHaveCount(0);
    await expect(page.getByText("Sign in to change groups")).toBeVisible();
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(page.getByText(/^Held for the owner's approval: Side project\./)).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("renames a group with its extra card, adds and removes groups, sources and repos, and lists it all", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const problems = watch(page);
    await signIn(page, { body: GROUPS_YML });
    await withGroups(page);
    const asked = await repoAnswers(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    // The held group says so, with the way to Approve and run.
    await item(page, "Side project").click();
    await expect(item(page, "Side project")).toHaveAttribute("aria-pressed", "true");
    await expect(panel(page)).toContainText("Held · waits for approval");
    await expect(panel(page).getByRole("link", { name: "Open Approve and run" })).toHaveAttribute("href", "#overview");
    // Client, approved with its one private repo, renamed: the new name waits, and its extra card follows.
    await item(page, "Client").click();
    await expect(panel(page)).toBeFocused();
    const label = panel(page).getByRole("textbox", { name: "Label" });
    await label.fill("Clients");
    await expect(item(page, "Clients")).toContainText("was Client");
    await expect(panel(page)).toContainText("Waits for approval · renamed from Client");
    await expect(panel(page)).toContainText("1 extra card counts this group: it follows the new name.");
    await expect(label).toHaveAccessibleDescription(/Waits for approval/);
    // A source ticked in.
    await panel(page).getByRole("checkbox", { name: /s1/ }).check();
    await expect(panel(page).getByRole("switch", { name: "Count repos you don't own, Clients" })).toBeEnabled();
    // A repo by name is checked on GitHub: not found and private are refused, public is added.
    const repo = panel(page).getByRole("textbox", { name: "Add a repo to Clients" });
    await repo.fill("acme/nowhere");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("alert")).toHaveText("Not found or not public: if it's private, add it by ID.");
    await repo.fill("acme/secret");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("alert")).toHaveText(/^That repo is private: add it by its ID/);
    // When GitHub can't say, nothing goes into the public tallied.yml by name, and the field says why.
    await repo.fill("acme/busy");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("alert")).toHaveText(
      "GitHub answered 503 when asked about it. Try again, or add it by its ID.",
    );
    await repo.fill("acme/offline");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("alert")).toHaveText(/^GitHub couldn't be reached to check it\./);
    await expect(panel(page).getByRole("list", { name: "Repos in Clients" })).not.toContainText("acme/");
    await repo.fill("acme/kit");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("list", { name: "Repos in Clients" })).toContainText("acme/kit");
    expect(asked).toEqual(["acme/nowhere", "acme/secret", "acme/busy", "acme/offline", "acme/kit"]);
    // Removing the last repo moves focus to the field for another.
    await panel(page).getByRole("button", { name: "Remove acme/kit from Clients" }).click();
    await expect(repo).toBeFocused();
    await expect(panel(page).getByRole("list", { name: "Repos in Clients" })).not.toContainText("acme/kit");
    // The group's own Count repos you don't own, read with what it does.
    const count = panel(page).getByRole("switch", { name: "Count repos you don't own, Clients" });
    await expect(count).toHaveAccessibleDescription(/Your work in repos no source owns/);
    await count.click();
    await expect(count).toBeChecked();
    // A new group starts with the first source; the count says how many there are.
    await page.getByRole("button", { name: "Add a group" }).click();
    await expect(item(page, "Group 5")).toHaveAttribute("aria-pressed", "true");
    await expect(panel(page)).toBeFocused();
    await expect(panel(page).getByRole("checkbox", { name: /s1/ })).toBeChecked();
    await expect(page.getByText("5 of 20")).toBeVisible();
    await section(page, "What strangers see").click();
    await expect(page.getByRole("tabpanel")).toContainText("For All and 5 groups");
    await section(page, "Groups").click();
    // Remove asks first, says what goes with it, and Keep puts focus back.
    await item(page, "Open source").click();
    await panel(page).getByRole("button", { name: "Remove group" }).click();
    const question = page.getByRole("alertdialog", { name: "Remove Open source?" });
    await expect(question).toHaveAccessibleDescription("Its row leaves the data file.");
    await expect(question.getByRole("button", { name: "Keep" })).toBeFocused();
    // Escape keeps it too.
    await page.keyboard.press("Escape");
    await expect(question).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Remove group" })).toBeFocused();
    await panel(page).getByRole("button", { name: "Remove group" }).click();
    await question.getByRole("button", { name: "Keep" }).click();
    await expect(panel(page).getByRole("button", { name: "Remove group" })).toBeFocused();
    await panel(page).getByRole("button", { name: "Remove group" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(item(page, "Open source")).toHaveCount(0);
    await expect(panel(page)).toBeFocused();
    // Review and save lists each change, the removed group as removed, not as a chain of renames.
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: /changes?$/ });
    for (const words of ["Group's label", "Clients", "Count repos you don't own", "Group 5", "Open source"])
      await expect(summary).toContainText(words);
    await expect(summary).not.toContainText("Side project");
    await expect(summary).not.toContainText(CLIENT_ID);
    // The repos GitHub didn't find or couldn't answer about are the browser's only complaints.
    expect(problems.filter((line) => !/status of (404|503)|net::ERR_FAILED/.test(line))).toEqual([]);
  });

  test("a label the run refuses is said at the field, which keeps it, and Undo puts the old one back", async ({
    page,
  }) => {
    await signIn(page, { body: GROUPS_YML });
    await withGroups(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    await item(page, "Client").click();
    const label = panel(page).getByRole("textbox", { name: "Label", exact: true });
    await label.fill("All");
    await expect(label).toHaveAttribute("aria-invalid", "true");
    // The message describes the field; its name stays "Label".
    await expect(label).toHaveAccessibleName("Label");
    await expect(label).toHaveAccessibleDescription(/The run would refuse this label/);
    await expect(label).toHaveValue("All");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(label).toHaveValue("Client");
    await expect(label).toHaveAttribute("aria-invalid", "false");
  });

  test("with no groups listed, Add a group writes All out first and opens the new group", async ({ page }) => {
    await signIn(page);
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    await expect(panel(page)).toContainText("While your tallied.yml lists no groups");
    await page.getByRole("button", { name: "Add a group" }).click();
    await expect(page.getByRole("list", { name: "Your groups" }).getByRole("button")).toHaveCount(2);
    await expect(item(page, "Group 2")).toHaveAttribute("aria-pressed", "true");
    await expect(item(page, "All")).toContainText("s1");
  });

  test("at twenty groups, Add a group adds none and says why", async ({ page }) => {
    const twenty = `${TALLIED_YML}groups:\n${Array.from({ length: 20 }, (_, i) => `  - label: G${i + 1}\n    sources: [s1]\n`).join("")}`;
    await signIn(page, { body: twenty });
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    const add = page.getByRole("button", { name: "Add a group" });
    await expect(add).toHaveAttribute("aria-disabled", "true");
    await expect(add).toHaveAccessibleDescription("20 of 20");
    // Playwright waits for an aria-disabled button to be enabled, so the click is forced: it must still add nothing.
    await add.click({ force: true });
    await expect(page.getByRole("list", { name: "Your groups" }).getByRole("button")).toHaveCount(20);
    await expect(draftStatus(page)).toHaveText(/No changes/);
  });

  test("Remove asks with how many extra cards go along", async ({ page }) => {
    await signIn(page, { body: GROUPS_YML });
    await withGroups(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    await item(page, "Client").click();
    await panel(page).getByRole("button", { name: "Remove group" }).click();
    await expect(page.getByRole("alertdialog", { name: "Remove Client?" })).toHaveAccessibleDescription(
      "Its row leaves the data file, and 1 extra card that counts it is removed too.",
    );
  });

  test("a new group with one repo by its ID may wait, and the panel says why", async ({ page }) => {
    await signIn(page, { body: GROUPS_YML });
    await withGroups(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await section(page, "Groups").click();
    await page.getByRole("button", { name: "Add a group" }).click();
    await panel(page).getByRole("checkbox", { name: /s1/ }).uncheck();
    await panel(page).getByRole("textbox", { name: "Add a repo to Group 5" }).fill("R_kgDOnew0001");
    await panel(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(panel(page).getByRole("textbox", { name: "Label" })).toHaveAccessibleDescription(/Waits for approval/);
    await expect(panel(page).getByRole("switch", { name: /Count repos you don't own/ })).toBeDisabled();
  });

  test("Approve and run lists the held group as waiting", async ({ page }) => {
    await signIn(page, { body: GROUPS_YML });
    await withGroups(page);
    await page.reload();
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await page.getByRole("link", { name: "Overview" }).click();
    await expect(
      page.getByRole("listitem").filter({ hasText: "Group Side project: held by the last run" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve and run" })).toBeVisible();
  });

  test("nothing runs past the window, from a phone to a desktop, with a group renamed and Remove asked", async ({
    page,
  }) => {
    for (const width of [320, 390, 768, 864, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, { body: GROUPS_YML });
      await withGroups(page);
      await page.reload();
      await expect(draftStatus(page)).toHaveText(/No changes/);
      await section(page, "Groups").click();
      await item(page, "Client").click();
      await panel(page).getByRole("textbox", { name: "Label" }).fill("Clients with a much longer label");
      await panel(page).getByRole("button", { name: "Remove group" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      expect([width, await page.evaluate(overflowing)]).toEqual([width, []]);
      await page.goto("about:blank");
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  for (const scheme of ["dark", "light"] as const) {
    test(`axe finds nothing in Groups on a phone and a desktop, ${scheme}, with marks, a held group and Remove asked`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await signIn(page, { body: GROUPS_YML });
        await withGroups(page);
        await page.reload();
        await expect(draftStatus(page)).toHaveText(/No changes/);
        await section(page, "Groups").click();
        const scan = async (state: string) => {
          const result = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
            .analyze();
          const found = result.violations.map(
            (v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0]?.target.join(" ") ?? ""}`,
          );
          expect([width, state, found]).toEqual([width, state, []]);
        };
        await item(page, "Side project").click();
        await scan("held");
        await item(page, "Client").click();
        await panel(page).getByRole("textbox", { name: "Label" }).fill("Clients");
        await panel(page).getByRole("button", { name: "Remove group" }).click();
        await scan("renamed, Remove asked");
        await page.goto("about:blank");
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  }
});

test.describe("Settings' Cards", () => {
  test.afterEach(async ({ page, context }) => {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  const CARDS_YML = `${TALLIED_YML}cards:\n  preset: forest\n`;
  const shelfPlaces = (page: Page) => page.getByRole("list", { name: "On your profile card" });
  const previewImage = (page: Page) => page.getByRole("figure", { name: "Preview" }).getByRole("img");
  /** The shelf's tiles: every trophy's button, in the sections by card. */
  const tiles = (page: Page) => page.getByRole("region", { name: /trophies$/ }).getByRole("button");
  /** A name as a pattern's own text, whatever characters it holds. */
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  /** The tile of the trophy named `name`, by its whole name. */
  const tile = (page: Page, name: string) =>
    page.getByRole("region", { name: /trophies$/ }).getByRole("button", { name: new RegExp(`^${literal(name)}\\s*,`) });

  test("signed out: the published look and trophies, read-only, with the published profile card", async ({ page }) => {
    const problems = watch(page);
    // Signed out, the preview is the card the run published: the studio's script isn't loaded for it.
    const scripts: string[] = [];
    page.on("request", (request) => scripts.push(new URL(request.url()).pathname));
    await onGithubIo(page);
    await page.route(`${GITHUB_IO}/cards/look.json`, async (route) => {
      const response = await route.fetch({ url: "http://127.0.0.1:4174/full/cards/look.json" });
      const look = await response.json();
      return route.fulfill({ json: { ...look, cards: { ...look.cards, preset: "ember", mode: "dark" } } });
    });
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(section(page, "Cards")).toContainText("Ember · Dark");
    await section(page, "Cards").click();
    await expect(page.getByText("How this site's cards look, as its last publish drew them.")).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: "Ember" })).toBeVisible();
    await expect(page.getByText("Sign in to change the cards")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(previewImage(page)).toBeVisible();
    await expect(previewImage(page)).toHaveAttribute("src", /cards\/profile-narrow\.svg\?v=/);
    await expect(page.getByRole("definition").filter({ hasText: /highest earned|None earned yet/ })).toBeVisible();
    expect(scripts.some((path) => path.endsWith("/studio.js"))).toBe(false);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("signed out, without cards/look.json, says it isn't published", async ({ page }) => {
    await onGithubIo(page);
    await page.route(`${GITHUB_IO}/cards/look.json`, (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto(`${GITHUB_IO}/dashboard/#settings`);
    await expect(section(page, "Cards")).toContainText("Not published");
    await section(page, "Cards").click();
    await expect(page.getByText("Not published: The card settings aren't published yet.")).toBeVisible();
  });

  test("changes the look and how languages are drawn, redraws the preview, and lists it all with no mark", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const problems = watch(page);
    await signIn(page, { body: CARDS_YML });
    await expect(draftStatus(page)).toHaveText(/No changes/);
    await expect(section(page, "Cards")).toContainText("Forest · Auto");
    await section(page, "Cards").click();
    const presets = page.getByRole("group", { name: /^Preset/ });
    await expect(presets.getByRole("radio", { name: "Forest" })).toBeChecked();
    await expect(previewImage(page)).toBeVisible({ timeout: 30_000 });
    const before = await previewImage(page).getAttribute("src");
    await page.getByRole("radiogroup", { name: "Layout" }).getByRole("radio", { name: "Ledger" }).click();
    // The radio itself is hidden inside its swatch, so the swatch is what's clicked.
    await presets.locator("label").filter({ hasText: "Deep sea" }).click();
    await page.getByRole("radio", { name: "Dark" }).click();
    await page.getByRole("radio", { name: "The preset's" }).click();
    await page.getByRole("radio", { name: "Squares" }).click();
    await page.getByRole("radio", { name: "Recolor every logo" }).click();
    await expect(draftStatus(page)).toHaveText(/Changed/);
    await expect(section(page, "Cards")).toContainText("Deep sea · Dark");
    await expect(presets.getByRole("radio", { name: "Deep sea" })).toBeChecked();
    // The preview draws the draft's look.
    await expect(previewImage(page)).not.toHaveAttribute("src", before ?? "", { timeout: 30_000 });
    // Arrow keys move between the presets, as native radios do.
    await presets.getByRole("radio", { name: "Deep sea" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(presets.getByRole("radio", { name: "Ember" })).toBeChecked();
    await page.getByRole("button", { name: "Review and save" }).click();
    const summary = page.getByRole("region", { name: /changes?$/ });
    for (const text of [
      "Layout",
      "Ledger",
      "Preset",
      "Ember",
      "Mode",
      "Dark",
      "Language colors",
      "The preset's",
      "Language marks",
      "Squares",
      "Logos",
      "Recolor every logo",
    ])
      await expect(summary).toContainText(text);
    await expect(summary.getByText(/Shows (more|less)|Waits for approval/)).toHaveCount(0);
    await linesTab(page).click();
    await expect(page.getByRole("region", { name: "Changed lines of tallied.yml" })).toContainText("preset: ember");
    expect(problems).toEqual([]);
  });

  test("a color of your own: added for a language, changed and taken away, with focus kept", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: CARDS_YML });
    await section(page, "Cards").click();
    const language = page.getByRole("combobox", { name: "Language" });
    const first = await language.inputValue();
    await page.getByLabel("Color", { exact: true }).fill("#00add8");
    await page.getByRole("button", { name: `Add ${first}'s color` }).click();
    const own = page.getByRole("list", { name: "Colors of your own" });
    await expect(own).toContainText(first);
    await expect(own).toContainText("#00add8");
    await expect(language).not.toHaveValue(first);
    const second = await language.inputValue();
    await page.getByRole("button", { name: `Add ${second}'s color` }).click();
    await expect(own.getByRole("listitem")).toHaveCount(2);
    // A color is set once the picker closes: fill gives the input its change too.
    await own.getByRole("listitem").first().locator("input[type=color]").fill("#111111");
    await expect(own).toContainText("#111111");
    // Remove takes its own row away, so focus moves to the next row's Remove, then to the language picker.
    await page.getByRole("button", { name: `Remove the color for ${first}` }).click();
    await expect(page.getByRole("button", { name: `Remove the color for ${second}` })).toBeFocused();
    await page.getByRole("button", { name: `Remove the color for ${second}` }).click();
    await expect(own).toHaveCount(0);
    await expect(language).toBeFocused();
    await expect(draftStatus(page)).toHaveText(/No changes/);
  });

  test("the trophy shelf: picks up to three, swaps two places, takes one off and clears", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: CARDS_YML });
    await section(page, "Cards").click();
    await expect(shelfPlaces(page)).toContainText("1. Empty");
    const count = await tiles(page).count();
    expect(count).toBeGreaterThan(30);
    // Earned shows only the lit ones.
    await page.getByRole("button", { name: /^Earned \d+$/ }).click();
    const earned = await tiles(page).count();
    expect(earned).toBeLessThan(count);
    await page.getByRole("button", { name: /^All \d+$/ }).click();
    const names = await tiles(page).evaluateAll((buttons) =>
      buttons.slice(0, 4).map((b) => (b.textContent ?? "").split(",")[0]?.trim() ?? ""),
    );
    const [a = "", b = "", c = "", d = ""] = names;
    for (const name of [a, b, c]) await tile(page, name).click();
    await expect(page.getByRole("status").filter({ hasText: `${c} is third on the card.` })).toBeVisible();
    await expect(shelfPlaces(page)).toContainText(`1. ${a}`);
    await expect(shelfPlaces(page)).toContainText(`3. ${c}`);
    await expect(tile(page, a)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("3 are picked: take one off to add another.")).toBeVisible();
    // A fourth has no room, and says so.
    const fourth = tile(page, d);
    await expect(fourth).toHaveAttribute("aria-disabled", "true");
    await fourth.click({ force: true });
    await expect(page.getByRole("status").filter({ hasText: `Take one off to add ${d}` })).toBeVisible();
    // Choosing the first place and then the third swaps them.
    const at = (name: string, place: string) =>
      shelfPlaces(page).getByRole("button", { name: new RegExp(`^\\d\\. ${literal(name)}, ${place}`) });
    // Choosing the same place twice swaps nothing.
    await at(b, "second").click();
    await at(b, "second").click();
    await expect(page.getByRole("status").filter({ hasText: "Nothing swapped." })).toBeVisible();
    await at(a, "first").click();
    await at(c, "third").click();
    await expect(shelfPlaces(page)).toContainText(`1. ${c}`);
    await expect(shelfPlaces(page)).toContainText(`3. ${a}`);
    // Remove takes one off, and its own place with it, so focus moves to the places; Clear goes back to the highest three.
    await page.getByRole("button", { name: `Remove ${b} from the card` }).click();
    await expect(shelfPlaces(page)).toContainText("3. Empty");
    await expect(shelfPlaces(page)).toBeFocused();
    await page.getByRole("button", { name: "Review and save" }).click();
    await expect(page.getByRole("region", { name: /changes?$/ })).toContainText("Trophies on the profile card");
    await page.getByRole("button", { name: "Back to editing" }).click();
    await page.getByRole("button", { name: "Clear: show my highest" }).click();
    await expect(shelfPlaces(page)).toContainText("1. Empty");
    await expect(shelfPlaces(page)).toBeFocused();
    await expect(draftStatus(page)).toHaveText(/No changes/);
  });

  test("says so when the preview's script can't load", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, { body: CARDS_YML });
    await page.route("**/dashboard/studio.js*", (route) => route.fulfill({ status: 500, body: "" }));
    await section(page, "Cards").click();
    await expect(page.getByRole("figure", { name: "Preview" }).getByRole("status")).toHaveText(
      "The preview couldn't load. The Card studio shows every card.",
    );
    await expect(page.getByRole("radiogroup", { name: "Layout" })).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`axe finds nothing in Cards from a phone to a desktop, ${scheme}, filled in too, and nothing runs off the page`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await signIn(page, { body: CARDS_YML });
      for (const width of [320, 390, 768, 900, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(draftStatus(page)).toHaveText(/No changes/);
        await section(page, "Cards").click();
        await expect(previewImage(page)).toBeVisible({ timeout: 30_000 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        // No pill's label runs past its pill, which clips it without making the page any wider.
        const clipped = await page
          .getByRole("radiogroup")
          .getByRole("radio")
          .evaluateAll((pills) =>
            pills.filter((pill) => pill.scrollWidth > pill.clientWidth + 1).map((pill) => pill.textContent),
          );
        expect([width, clipped]).toEqual([width, []]);
        const result = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
          .analyze();
        expect(result.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
      }
      // Filled in: three trophies picked, a place chosen to swap, and a color of your own.
      for (const name of await tiles(page).evaluateAll((buttons) =>
        buttons.slice(0, 3).map((b) => (b.textContent ?? "").split(",")[0]?.trim() ?? ""),
      ))
        await tile(page, name).click();
      await shelfPlaces(page).getByRole("button").first().click();
      await page.getByRole("button", { name: /^Add .*'s color$/ }).click();
      await expect(page.getByRole("list", { name: "Colors of your own" })).toBeVisible();
      const filled = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();
      expect(filled.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
    });
  }
});
