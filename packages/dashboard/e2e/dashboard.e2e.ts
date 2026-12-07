// The dashboard in a real browser: the Overview's figures, the stat deck's keyboard and buttons, card alt texts, the
// Split tab, the problem states, the layout at phone, tablet and desktop widths, light and dark, and the page's
// security policy. The site is e2e/site.ts; its data is core's publish test data (ten commits, five public).

import { expect, type Page, test } from "@playwright/test";

/** Console errors, uncaught errors and policy violations while a page loads, which the page should have none of. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
}

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

test.describe("the Overview", () => {
  test("shows the year's commits, four figures and how fresh the data is, with no errors", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/full/dashboard/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("10 commits in the past year.");
    for (const [label, value] of [
      ["Pull requests merged", "10"],
      ["Reviews given", "10"],
      ["Active days", "3"],
    ] as const) {
      await expect(page.locator("dt", { hasText: label }).first().locator("+ dd")).toHaveText(value);
    }
    await expect(page.getByRole("status")).toContainText("Updated");
    expect(problems).toEqual([]);
  });

  test("each card is shown with the alt text the run wrote for it", async ({ page }) => {
    await page.goto("/full/dashboard/");
    await expect(page.getByRole("tabpanel").getByRole("img")).toHaveAttribute(
      "alt",
      'The activity card: "activity" & more',
    );
  });

  test("the Split card's tab shows only once the run publishes that card", async ({ page }) => {
    await page.goto("/full/dashboard/");
    await expect(page.getByRole("tab")).toHaveCount(7);
    await expect(tab(page, "Public and private")).toBeVisible();
    await page.goto("/no-split/dashboard/");
    await expect(page.getByRole("tab")).toHaveCount(6);
    await expect(tab(page, "Public and private")).toHaveCount(0);
  });
});

test.describe("the stat deck", () => {
  test("arrow keys, Home and End move the selection and the focus, wrapping at the ends", async ({ page }) => {
    await page.goto("/full/dashboard/");
    await tab(page, "Activity").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Rhythm")).toBeFocused();
    await expect(tab(page, "Rhythm")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toContainText("Busiest hour");
    await page.keyboard.press("End");
    await expect(tab(page, "Public and private")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Activity")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Public and private")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tab(page, "Activity")).toHaveAttribute("aria-selected", "true");
  });

  test("the previous and next buttons step through the cards and say where they are", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/full/dashboard/");
    await page.getByRole("button", { name: "Next card" }).click();
    await expect(tab(page, "Rhythm")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[aria-live=polite]")).toHaveText("Rhythm, 2 of 7");
    await page.getByRole("button", { name: "Previous card" }).click();
    await page.getByRole("button", { name: "Previous card" }).click();
    await expect(page.locator("[aria-live=polite]")).toHaveText("Public and private, 7 of 7");
  });
});

test.describe("when there's nothing to show", () => {
  test("no data file yet: says it appears after the first approved run", async ({ page }) => {
    await page.goto("/no-data/dashboard/");
    await expect(page.getByRole("alert").getByRole("heading")).toHaveText("No tallied.json here yet.");
  });

  test("a data file from an older Tallied: says the next run rewrites it", async ({ page }) => {
    await page.goto("/older/dashboard/");
    await expect(page.getByRole("alert").getByRole("heading")).toHaveText(
      "tallied.json is from an older version of Tallied.",
    );
  });
});

test.describe("layout", () => {
  for (const width of [320, 390, 768, 900, 1440]) {
    test(`at ${width}px nothing is wider than the window, and the card fits its width`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/full/dashboard/");
      const card = page.getByRole("tabpanel").getByRole("img");
      await expect(card).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Below the wide breakpoint (54rem, 864px) the narrow card, never drawn wider than it is.
      const src = await card.evaluate((img: HTMLImageElement) => img.currentSrc);
      expect(src.endsWith(width < 864 ? "/cards/activity-narrow.svg" : "/cards/activity.svg")).toBe(true);
    });
  }
});

test.describe("light and dark", () => {
  for (const colorScheme of ["dark", "light"] as const) {
    test(`in ${colorScheme} mode the page takes that mode's colors`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/full/dashboard/");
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
