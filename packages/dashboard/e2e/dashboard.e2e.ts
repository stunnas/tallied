// The dashboard in a real browser: the Overview's figures, the stat deck's keyboard, focus and buttons, card alt
// texts, the Split tab, the problem states, the layout at phone, tablet and desktop widths, light and dark, and no
// console errors (security-policy violations included) once the page has loaded. The site is e2e/pages-server.ts;
// its data is core's small year (ten commits, five public).

import { expect, type Page, test } from "@playwright/test";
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

/** Opens a site's dashboard and waits until everything it loads (data, snippet, card, icon) has arrived. */
async function open(page: Page, site: string): Promise<void> {
  await page.goto(`/${site}/dashboard/`);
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
  return [...document.querySelectorAll("header *, main *")]
    .filter((el) => !el.parentElement?.closest("[role=tablist]") && !el.closest(".sr-only"))
    .filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && (box.right > window.innerWidth + 0.5 || box.left < -0.5);
    })
    .map((el) => `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}`);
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
  const tiles = (page: Page) => page.getByRole("region", { name: "Trophies" }).getByRole("img");
  const filter = (page: Page, name: RegExp | string) =>
    page.getByRole("group", { name: "Filter trophies" }).getByRole("button", { name });
  const shown = (page: Page) => page.getByRole("group", { name: "Filter trophies" }).getByText(/\d+ shown/);

  test("shows every trophy's tile, earned or not, from the run's cards/trophies/", async ({ page }) => {
    await open(page, "full");
    await tab(page, "Trophies").click();
    await expect(filter(page, "All 37")).toHaveAttribute("aria-pressed", "true");
    await expect(tiles(page)).toHaveCount(37);
    await expect(shown(page)).toHaveText("37 shown");
    await expect(tiles(page).first()).toHaveAttribute("src", /\/cards\/trophies\/full-tally\.svg$/);
    await expect(tiles(page).first()).toHaveAccessibleName(/^Full Tally, (Level \d of 5|Not yet|Needs a setting)$/);
  });

  test("Earned and Not yet split the tiles between them, faded only when not yet earned", async ({ page }) => {
    await open(page, "full");
    await tab(page, "Trophies").click();
    const count = async (name: RegExp) => Number(((await filter(page, name).textContent()) ?? "").match(/\d+$/)?.[0]);
    const earned = await count(/^Earned \d+$/);
    const notYet = await count(/^Not yet \d+$/);
    expect(earned + notYet).toBe(37);
    expect(earned).toBeGreaterThan(0);
    await filter(page, /^Earned \d+$/).click();
    await expect(tiles(page)).toHaveCount(earned);
    await expect(shown(page)).toHaveText(`${earned} shown`);
    expect(await tiles(page).evaluateAll((imgs) => imgs.some((img) => img.classList.contains("unearned")))).toBe(false);
    await filter(page, /^Not yet \d+$/).click();
    await expect(tiles(page)).toHaveCount(notYet);
    expect(await tiles(page).evaluateAll((imgs) => imgs.every((img) => img.classList.contains("unearned")))).toBe(true);
  });

  test("a card's filter shows only its trophies, and the filters combine", async ({ page }) => {
    await open(page, "full");
    await tab(page, "Trophies").click();
    await filter(page, "Activity").click();
    await expect(filter(page, "Activity")).toHaveAttribute("aria-pressed", "true");
    await expect(filter(page, "Every card")).toHaveAttribute("aria-pressed", "false");
    await expect(tiles(page)).toHaveCount(6);
    await expect(shown(page)).toHaveText("6 shown");
    await filter(page, /^Earned \d+$/).click();
    expect(await tiles(page).count()).toBeLessThanOrEqual(6);
    await filter(page, "Every card").click();
    await filter(page, /^All 37$/).click();
    await expect(tiles(page)).toHaveCount(37);
  });

  test("the grid is reachable by keyboard, and nothing runs past the window", async ({ page }) => {
    for (const width of [390, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "full");
      await tab(page, "Trophies").click();
      await page.getByRole("region", { name: "Trophies" }).focus();
      await expect(page.getByRole("region", { name: "Trophies" })).toBeFocused();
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
      expect(drawn.src.endsWith(width < 864 ? "/cards/activity-narrow.svg" : "/cards/activity.svg")).toBe(true);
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
