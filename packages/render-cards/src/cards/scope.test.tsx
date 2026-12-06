import { describe, expect, test } from "bun:test";
import { CARD_LAYOUTS, CARD_WIDTHS, type CardLook, type CardSpec, renderCard } from "../card/render.tsx";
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
const REPO = { kind: "repo", name: "octo-cat/hello" } as const;
// The longest a repo name can be: a 39-character owner and a 100-character name.
const LONG = {
  kind: "repo",
  name: `${"o".repeat(39)}/${"a-very-long-repository-name-".repeat(3)}${"x".repeat(16)}`,
} as const;

/** Each card's name as its title gives it, and a scoped card of each kind. */
const cards = (scope: ScopeLabel): readonly (readonly [string, string, (look: CardLook) => CardSpec])[] => [
  [
    "profile",
    "@octo-cat",
    (l) =>
      profileCard(
        {
          login: "octo-cat",
          commits: 120,
          prsMerged: 9,
          reviews: 14,
          streak: 3,
          languages: [{ name: "TypeScript", share: 1 }],
          trophies: [],
          scope,
        },
        l,
      ),
  ],
  [
    "languages",
    "Languages",
    (l) => languagesCard({ languages: [{ name: "Go", share: 1, lines: 900 }], count: 1, lines: 900, scope }, l),
  ],
  [
    "activity",
    "Activity",
    (l) =>
      activityCard(
        {
          streak: 2,
          longest: 5,
          activeDays: 40,
          weeks: [{ monday: "2026-11-30", activeDays: 2, elsewhereDays: 0 }],
          timezone: undefined,
          scope,
        },
        l,
      ),
  ],
  [
    "rhythm",
    "Rhythm",
    (l) =>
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
    "Pull requests",
    (l) =>
      pullRequestsCard(
        {
          opened: 5,
          merged: 4,
          closed: 1,
          mergeTime: { fromHours: 4, toHours: 24 },
          reviews: 3,
          commentsPerReview: 2,
          waitTime: { kind: "response", range: undefined },
          scope,
        },
        l,
      ),
  ],
  [
    "commit style",
    "Commit style",
    (l) =>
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
    "Projects",
    (l) =>
      projectsCard(
        scope.kind === "repo"
          ? { quietAfterDays: 180, releases: 2, testShare: 0.25, scope, state: "active", stars: 7 }
          : { quietAfterDays: 180, releases: 2, testShare: 0.25, scope },
        l,
      ),
  ],
];

/** One card's maker, by its name in cards(). */
function cardOf(scope: ScopeLabel, name: string): (look: CardLook) => CardSpec {
  const found = cards(scope).find(([n]) => n === name);
  if (found === undefined) throw new Error(`no ${name} card`);
  return found[2];
}

/** Words from each card's own meta line, after its scope. */
const OWN_META: Record<string, string> = {
  languages: "1 language",
  activity: "40 active days",
  rhythm: "In UTC",
  "commit style": "40 commits",
  projects: "test share by lines changed",
};

const cases = CARD_LAYOUTS.flatMap((layout) =>
  PRESETS.flatMap((preset) => CARD_WIDTHS.map((width) => [layout, preset, width] as const)),
);

describe.each(cards(LONG))("the %s card for the longest repo name", (name, title, make) => {
  test.each(cases)(
    "%s layout, %s, %s: every line fits, and the name is cut in the title",
    async (layout, preset, width) => {
      const card = await renderCard(make({ layout, preset, mode: "auto", width }), FONTS);
      const lines = await drawnLines(card.svg);
      for (const line of lines) {
        expect([line.text, line.width <= CARD.widths[width] - CARD.padding * 2]).toEqual([line.text, true]);
        expect([line.text, line.fallback]).toEqual([line.text, false]);
      }
      // The title keeps the card's name and "past year", and cuts the repo's name between them; the alt text has it whole.
      const first = lines[0]?.text ?? "";
      if (name === "profile") expect(first).toBe("@octo-cat · past year");
      else expect([first.startsWith(`${title} · `), first.endsWith("… · past year")]).toEqual([true, true]);
      expect(first).not.toContain(LONG.name);
      expect(card.alt).toContain(LONG.name);
      const texts = lines.map((l) => l.text);
      // The profile card names its scope beside its hero, cut there too.
      if (name === "profile")
        expect(texts.some((t) => t.toLowerCase().startsWith("commits in ") && t.endsWith("…"))).toBe(true);
      // However long the scope, the card's own meta words come after it, whole: the scope takes a line of its own.
      const own = OWN_META[name];
      if (own !== undefined) expect(texts.join(" ")).toContain(own);
      // The cards with no words of their own after the scope draw it alone.
      else expect(texts.some((t) => t.startsWith("Only ") && t.endsWith("…"))).toBe(true);
    },
  );
});

describe.each(cards(WORK))("the %s card for a group", (name, title, make) => {
  test("names the group in its title (the profile card beside its hero), its meta line, alt text and SVG title", async () => {
    const card = await renderCard(make({ layout: "signal", preset: "signal", mode: "dark", width: "wide" }), FONTS);
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    if (name === "profile") {
      expect(texts).toContain("@octo-cat · past year");
      expect(texts).toContain("commits in the Work group");
    } else expect(texts).toContain(`${title} · Work · past year`);
    expect(texts.some((t) => t.startsWith("Only the Work group"))).toBe(true);
    expect(card.alt.startsWith(`${title} for the Work group, past year`)).toBe(true);
    // Said once, at the start: the alt text doesn't end on the meta line's "Only …", nor count repos.
    expect(card.alt).not.toContain("Only the Work group");
    expect(card.alt).not.toContain("counted, not named");
    expect(card.svg).toContain(
      name === "profile" ? "@octo-cat, the Work group only</title>" : "for the Work group</title>",
    );
  });
});

describe("scoped wording", () => {
  test("a repo card names the repo in its title, meta line and alt text", async () => {
    const card = await renderCard(
      cardOf(
        REPO,
        "pull requests",
      )({
        layout: "signal",
        preset: "signal",
        mode: "dark",
        width: "narrow",
      }),
      FONTS,
    );
    const texts = (await drawnLines(card.svg)).map((l) => l.text);
    expect(texts).toContain("Pull requests · octo-cat/hello · past year");
    expect(texts).toContain("Only octo-cat/hello");
    expect(card.alt.startsWith("Pull requests for octo-cat/hello, past year:")).toBe(true);
  });

  test("Projects for a group draws only releases and test share, with no bar; for a repo, its state in words", async () => {
    const group = { quietAfterDays: 180, releases: 4, testShare: 0.25, scope: WORK };
    for (const layout of CARD_LAYOUTS) {
      const card = await renderCard(
        projectsCard(group, { layout, preset: "signal", mode: "dark", width: "wide" }),
        FONTS,
      );
      const texts = (await drawnLines(card.svg)).map((l) => l.text);
      expect([layout, texts.includes("—"), texts.some((t) => /^(Active|Quiet) \d/.test(t))]).toEqual([
        layout,
        false,
        false,
      ]);
      expect([layout, texts.some((t) => /Stars|Followers|Repos with activity/.test(t))]).toEqual([layout, false]);
      // No bar at all, not even an empty one, where a card over all groups has one.
      expect([layout, card.svg.includes("state-bar")]).toEqual([layout, false]);
      const all = await renderCard(
        projectsCard(
          {
            quietAfterDays: 180,
            releases: 4,
            testShare: 0.25,
            reposActive: 3,
            active: 2,
            quiet: 1,
            stars: 9,
            followers: 2,
            top: [],
            repos: { public: 3 },
          },
          { layout, preset: "signal", mode: "dark", width: "wide" },
        ),
        FONTS,
      );
      expect([layout, all.svg.includes("state-bar")]).toEqual([layout, true]);
      expect(card.alt).toBe(
        "Projects for the Work group, past year: 4 releases; test share, by lines changed, 25%. Repos and stars aren't counted by group.",
      );
    }
    const repo = (state: "active" | "quiet" | "none") =>
      renderCard(
        projectsCard(
          { quietAfterDays: 180, releases: 1, testShare: undefined, scope: REPO, state, stars: 1234 },
          { layout: "signal", preset: "signal", mode: "dark", width: "narrow" },
        ),
        FONTS,
      );
    const active = await repo("active");
    expect((await drawnLines(active.svg)).map((l) => l.text)).toEqual(
      expect.arrayContaining(["Active", "activity of yours in the last 180 days", "Stars", "1.2k"]),
    );
    expect(active.alt).toBe(
      "Projects for octo-cat/hello, past year: active, with activity of yours in the last 180 days. 1,234 stars, 1 release; test share, by lines changed, not shown.",
    );
    expect((await repo("quiet")).alt).toContain("past year: quiet, with no activity of yours in the last 180 days.");
    expect((await repo("none")).alt).toContain("past year: no activity of yours in the past year.");
  });

  test("a label that already ends in group isn't given a second one", async () => {
    const card = await renderCard(
      cardOf(
        { kind: "group", label: "Platform group" },
        "rhythm",
      )({
        layout: "signal",
        preset: "signal",
        mode: "dark",
        width: "narrow",
      }),
      FONTS,
    );
    expect(card.alt.startsWith("Rhythm for the Platform group, past year:")).toBe(true);
    expect((await drawnLines(card.svg)).map((l) => l.text).join(" ")).toContain("Only the Platform group ·");
  });
});
