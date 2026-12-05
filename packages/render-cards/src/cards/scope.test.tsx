import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, renderCard } from "../card/render.tsx";
import { CARD, PRESETS } from "../card/theme.ts";
import { drawnLines } from "../card-test-support.ts";
import { activityCard } from "./activity.tsx";
import { commitStyleCard } from "./commit-style.tsx";
import { languagesCard } from "./languages.tsx";
import { profileCard } from "./profile.tsx";
import { projectsCard } from "./projects.tsx";
import { pullRequestsCard } from "./pull-requests.tsx";
import { rhythmCard } from "./rhythm.tsx";
import type { ScopeLabel } from "./shared/scope.ts";

const FONTS = new URL("../../fonts/", import.meta.url);

const WORK: ScopeLabel = { kind: "group", label: "Work" };
const REPO: ScopeLabel = { kind: "repo", name: "octo-cat/hello" };
// The longest a repo name can be: a 39-character owner and a 100-character name.
const LONG: ScopeLabel = { kind: "repo", name: `${"o".repeat(39)}/${"a-very-long-repository-name-".repeat(4)}abc` };

const cards = (scope: ScopeLabel) =>
  [
    [
      "profile",
      (l: CardLook) =>
        profileCard(
          {
            login: "octo-cat",
            commits: 120,
            prsMerged: 9,
            reviews: 14,
            streak: 3,
            languages: [{ name: "TypeScript", share: 1 }],
            trophies: [],
            repos: undefined,
            scope,
          },
          l,
        ),
    ],
    [
      "languages",
      (l: CardLook) =>
        languagesCard({ languages: [{ name: "Go", share: 1, lines: 900 }], count: 1, lines: 900, scope }, l),
    ],
    [
      "activity",
      (l: CardLook) =>
        activityCard(
          {
            streak: 2,
            longest: 5,
            activeDays: 40,
            weeks: [{ monday: "2026-11-30", activeDays: 2 }],
            timezone: undefined,
            scope,
          },
          l,
        ),
    ],
    [
      "rhythm",
      (l: CardLook) =>
        rhythmCard(
          {
            byHour: Array.from({ length: 24 }, (_, h) => (h === 10 ? 6 : 0)),
            byWeekday: [6, 0, 0, 0, 0, 0, 0],
            busiestHour: 10,
            busiestWeekday: 0,
            sessions: 4,
            averageMinutes: 50,
            sessionGapMinutes: 120,
            timezone: undefined,
            scope,
          },
          l,
        ),
    ],
    [
      "pull requests",
      (l: CardLook) =>
        pullRequestsCard(
          {
            opened: 5,
            merged: 4,
            closed: 1,
            mergeTime: { fromHours: 4, toHours: 24 },
            reviews: 3,
            commentsPerReview: 2,
            waitTime: { kind: "response", range: undefined },
            repos: undefined,
            scope,
          },
          l,
        ),
    ],
    [
      "commit style",
      (l: CardLook) =>
        commitStyleCard(
          {
            commits: 40,
            typicalSize: { from: 10, to: 49 },
            types: [{ type: "feat", share: 1 }],
            other: 0,
            conventionalShare: 1,
            subjectLength: { from: 30, to: 49 },
            smallShare: 0.5,
            smallLines: 50,
            scope,
          },
          l,
        ),
    ],
    [
      "projects",
      (l: CardLook) =>
        projectsCard(
          {
            reposActive: 1,
            active: 1,
            quiet: 0,
            quietAfterDays: 180,
            stars: 7,
            followers: undefined,
            releases: 2,
            testShare: 0.25,
            top: [],
            repos: undefined,
            scope,
          },
          l,
        ),
    ],
  ] as const;

const cases = CARD_LAYOUTS.flatMap((layout) =>
  PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [layout, preset, width] as const)),
);

describe.each(cards(LONG))("the %s card for the longest repo name", (_, make) => {
  test.each(cases)(
    "%s layout, %s, %s: passes the card check, every line fits, the name cut",
    async (layout, preset, width) => {
      const card = await renderCard(make({ layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
      }
    },
  );
});

describe.each(cards(WORK))("the %s card for a group", (name, make) => {
  test("names the group where the repo count was, and in the alt text", async () => {
    const card = await renderCard(make({ layout: "signal", preset: "signal", mode: "dark", width: "wide" }), FONTS);
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    expect(texts.join(" ")).toContain("Work");
    expect(card.alt).toContain("Work group");
    // No card over all groups' wording survives: no repo count, no "past year:" without the group.
    expect(card.alt).not.toContain("private work counted");
    if (name !== "profile") expect(texts.some((t) => t.includes("Work"))).toBe(true);
  });
});

describe("scoped wording", () => {
  test("the title puts the scope between the card's name and past year, the alt text says it in words", async () => {
    const card = await renderCard(
      cards(WORK)[3][1]({ layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    expect((await drawnLines(card.svg)).map((l) => l.text)).toContain("Rhythm · Work · past year");
    expect(card.alt.startsWith("Rhythm for the Work group, past year:")).toBe(true);
    const repo = await renderCard(
      cards(REPO)[4][1]({ layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    expect(repo.alt).toContain("Pull requests for octo-cat/hello, past year:");
    expect(repo.alt.endsWith("Only octo-cat/hello.")).toBe(true);
  });

  test("the profile card keeps the login in its title and names the scope in its meta line", async () => {
    const card = await renderCard(
      cards(WORK)[0][1]({ layout: "signal", preset: "signal", mode: "dark", width: "narrow" }),
      FONTS,
    );
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    expect(texts).toContain("@octo-cat · past year");
    expect(texts).toContain("Only the Work group");
    expect(card.alt.startsWith("@octo-cat for the Work group, past year:")).toBe(true);
  });

  test("Projects for a group draws dashes for its repo figures and an empty bar with no legend", async () => {
    const group = {
      reposActive: undefined,
      active: undefined,
      quiet: undefined,
      quietAfterDays: 180,
      stars: undefined,
      followers: undefined,
      releases: 2,
      testShare: 0.25,
      top: [],
      repos: undefined,
      scope: WORK,
    };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(
        projectsCard(group, { layout, preset: "signal", mode: "dark", width: "wide" }),
        FONTS,
      );
      const texts = (await drawnLines(card.svg)).map((l) => l.text);
      expect([layout, texts.some((t) => /^(Active|Quiet) \d/.test(t))]).toEqual([layout, false]);
      expect(texts).toContain("—");
      expect(card.svg).toMatch(/<rect class="stroke-border-subtle" fill="none" stroke-width="1" x="0.5" y="0.5"/);
      expect(card.alt).toContain("Projects for the Work group, past year: repos aren't counted by group.");
    }
  });
});
