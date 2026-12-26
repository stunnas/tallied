import { describe, expect, test } from "bun:test";
import { publish, type ResolvedConfig, SCHEMA_VERSION, wideningChanges } from "@tallied/core";
import { collected, config, ID } from "@tallied/core/test-data";
import { editDraft, openDraft } from "./settings-draft.ts";
import { byKind, kindsFor, type Mark, marksOf, newMarksText, ungatedMarks, waitingMarks } from "./settings-marks.ts";
import { codeSpan, pullRequestBody } from "./settings-save.ts";

/** Core's test config, and the settings its published file approves. */
// With the Split card and contributions elsewhere off (each has no setting, and is on by default), so turning either on
// widens as it does before its first approval.
const base: ResolvedConfig = { ...config(), splitCard: false, contributionsElsewhere: false };
const approved = publish(collected([], []), base).settings;

/** Every node ID in core's test data, none of which may appear in a mark or the PR's text. */
const IDS = Object.values(ID);

/** One config per widening change in core's list (widening.ts's header), each from the approved one. */
const WIDENING: Readonly<Record<string, ResolvedConfig>> = {
  source: { ...base, sources: [...base.sources, { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" }] },
  "named-repo": { ...base, named: { ...base.named, repos: [ID.named] } },
  "named-owner": { ...base, named: { ...base.named, owners: ["acme"] } },
  "anonymous-row": {
    ...base,
    private: { ...base.private, anonymousRows: [{ id: ID.anon, number: 4, show: "lines" }] },
  },
  "show-count": { ...base, private: { ...base.private, showCount: true } },
  "first-review-times": { ...base, firstReviewTimes: true },
  "split-card": { ...base, splitCard: true },
  "contributions-elsewhere": { ...base, contributionsElsewhere: true },
};

describe("waitingMarks", () => {
  test("marks each of core's widening changes as waiting, by place, never by an ID", () => {
    for (const [kind, draft] of Object.entries(WIDENING)) {
      const core = wideningChanges(draft, approved);
      // Each entry is one change by core's rule, so the comparison below compares something.
      expect([kind, core.length]).toEqual([kind, 1]);
      const marks = waitingMarks(base, draft, approved);
      // The marks and core's rule agree, change for change.
      expect([kind, marks.map((mark) => mark.setting)]).toEqual([kind, core.map((change) => change.kind)]);
      expect(marks.every((mark) => mark.kind === "waits")).toBe(true);
      for (const id of IDS) expect([kind, marks.some((mark) => mark.text.includes(id))]).toEqual([kind, false]);
      expect(marks.some((mark) => mark.text.includes("TALLIED_SOURCE"))).toBe(false);
      // Nor the login of a named owner.
      expect(marks.some((mark) => mark.text.includes("acme"))).toBe(false);
    }
  });

  test("an anonymous row raised a level waits, named by its number", () => {
    const at = (show: "counts" | "everything"): ResolvedConfig => ({
      ...base,
      private: { ...base.private, anonymousRows: [{ id: ID.anon, number: 4, show }] },
    });
    const approvedRow = publish(collected([], []), at("counts")).settings;
    expect(waitingMarks(at("counts"), at("everything"), approvedRow)).toEqual([
      {
        kind: "waits",
        setting: "anonymous-show",
        text: "Private project 4: raised from Counts to Everything",
        number: 4,
      },
    ]);
    // Lowered, it shows less, which core doesn't hold.
    expect(waitingMarks(at("everything"), at("counts"), approvedRow)).toEqual([]);
  });

  test("a change tallied.yml already had when opened isn't the draft's, so isn't marked", () => {
    const already = WIDENING["show-count"] as ResolvedConfig;
    expect(wideningChanges(already, approved)).toHaveLength(1);
    expect(waitingMarks(already, already, approved)).toEqual([]);
    // A second one, made in the draft, is.
    const both: ResolvedConfig = { ...already, firstReviewTimes: true };
    expect(waitingMarks(already, both, approved).map((mark) => mark.setting)).toEqual(["first-review-times"]);
  });

  test("a source, named owner or anonymous row the file already had isn't the draft's, wherever it moved", () => {
    const s2 = { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" } as const;
    const s3 = { label: "s3", kind: "github", secret: "TALLIED_SOURCE_3" } as const;
    const sources = (list: ResolvedConfig["sources"]): ResolvedConfig => ({ ...base, sources: list });
    expect(waitingMarks(sources([...base.sources, s2]), sources([s2, ...base.sources]), approved)).toEqual([]);
    // A source given another secret is new, though its label is the same.
    expect(
      waitingMarks(
        sources([...base.sources, s2]),
        sources([...base.sources, { ...s2, secret: "OTHER" }]),
        approved,
      ).map((mark) => mark.setting),
    ).toEqual(["source"]);
    expect(waitingMarks(sources([...base.sources, s2]), sources([...base.sources, s2, s3]), approved)).toHaveLength(1);
    const owners = (list: string[]): ResolvedConfig => ({ ...base, named: { ...base.named, owners: list } });
    expect(waitingMarks(owners(["Acme"]), owners(["acme"]), approved)).toEqual([]);
    const rows = (list: ResolvedConfig["private"]["anonymousRows"]): ResolvedConfig => ({
      ...base,
      private: { ...base.private, anonymousRows: list },
    });
    const a = { id: ID.anon, number: 4, show: "lines" } as const;
    const b = { id: ID.p1, number: 5, show: "counts" } as const;
    expect(waitingMarks(rows([a]), rows([b, a]), approved).map((mark) => [mark.text, mark.number])).toEqual([
      ["Private project 5: a new anonymous row, showing Counts", 5],
    ]);
  });

  test("a named repo moved to another place in its list isn't a new change", () => {
    const two: ResolvedConfig = { ...base, named: { ...base.named, repos: [ID.named, ID.p1] } };
    const swapped: ResolvedConfig = { ...base, named: { ...base.named, repos: [ID.p1, ID.named] } };
    expect(waitingMarks(two, swapped, approved)).toEqual([]);
  });
});

describe("ungatedMarks", () => {
  test("Count repos you don't own: on shows more, off shows less", () => {
    const off: ResolvedConfig = { ...base, countReposYouDontOwn: false };
    const on: ResolvedConfig = { ...base, countReposYouDontOwn: true };
    expect(ungatedMarks(off, on, approved).map((mark) => [mark.kind, mark.setting])).toEqual([
      ["more", "countReposYouDontOwn"],
    ]);
    expect(ungatedMarks(on, off, approved).map((mark) => [mark.kind, mark.setting])).toEqual([
      ["less", "countReposYouDontOwn"],
    ]);
  });

  test("an excluded path added shows less, and one taken off shows more, each with its path", () => {
    const before: ResolvedConfig = { ...base, exclude: ["docs/**", "*.snap"] };
    const after: ResolvedConfig = { ...base, exclude: ["*.snap", "vendor/**"] };
    expect(ungatedMarks(before, after, approved).map((mark) => [mark.kind, mark.path])).toEqual([
      ["more", "docs/**"],
      ["less", "vendor/**"],
    ]);
    // A path listed twice and then once still leaves its lines out: no change.
    expect(ungatedMarks({ ...base, exclude: ["a/**", "a/**"] }, { ...base, exclude: ["a/**"] }, approved)).toEqual([]);
  });

  test("lines in shared commits, the time zone and the hour get no mark", () => {
    const changedAll: ResolvedConfig = { ...base, coAuthoredLines: "full", timezone: "Europe/Paris", scheduleHour: 9 };
    expect(ungatedMarks(base, changedAll, approved)).toEqual([]);
    expect(waitingMarks(base, changedAll, approved)).toEqual([]);
  });
});

/** A tallied.yml with core's test config's one source, which its published settings approve. */
const FILE = `schemaVersion: ${SCHEMA_VERSION}
sources:
  - label: s1
    kind: github
    secret: TALLIED_SOURCE_1
countReposYouDontOwn: false
exclude: [docs/**]
`;

const draft = () => {
  const opened = openDraft(FILE);
  if (!opened.ok) throw new Error("The test file should open.");
  return opened.draft;
};

describe("ungatedMarks, privacy", () => {
  const withCount = (on: boolean): ResolvedConfig => ({ ...base, private: { ...base.private, showCount: on } });
  const row = (show: "counts" | "lines" | "everything"): ResolvedConfig => ({
    ...base,
    private: { ...base.private, anonymousRows: [{ id: ID.anon, number: 4, show }] },
  });

  test("the count turned off shows less; turned on waits, or shows more where it's already approved", () => {
    const countApproved = { ...approved, showCount: true };
    expect(ungatedMarks(withCount(true), withCount(false), countApproved).map((mark) => mark.kind)).toEqual(["less"]);
    // On in the file but never approved, so never published: turning it off changes nothing strangers see.
    expect(ungatedMarks(withCount(true), withCount(false), approved)).toEqual([]);
    // Not approved: core holds it, so it isn't marked here (waitingMarks marks it).
    expect(ungatedMarks(withCount(false), withCount(true), approved)).toEqual([]);
    expect(waitingMarks(withCount(false), withCount(true), approved).map((mark) => mark.setting)).toEqual([
      "show-count",
    ]);
    expect(ungatedMarks(withCount(false), withCount(true), countApproved).map((mark) => mark.kind)).toEqual(["more"]);
    expect(waitingMarks(withCount(false), withCount(true), countApproved)).toEqual([]);
  });

  test("a row's level lowered shows less, raised to what's approved shows more, raised past it waits", () => {
    const at = (show: "counts" | "lines" | "everything") => publish(collected([], []), row(show)).settings;
    expect(ungatedMarks(row("everything"), row("counts"), at("everything")).map((m) => [m.kind, m.text])).toEqual([
      ["less", "Private project 4: Everything to Counts, lowered"],
    ]);
    expect(ungatedMarks(row("counts"), row("lines"), at("everything")).map((m) => m.kind)).toEqual(["more"]);
    expect(waitingMarks(row("counts"), row("lines"), at("everything"))).toEqual([]);
    // Past what's approved: the run publishes it up to Lines without asking, and holds the rest for approval.
    expect(ungatedMarks(row("counts"), row("everything"), at("lines")).map((m) => [m.kind, m.text, m.number])).toEqual([
      ["more", "Private project 4: Counts to Lines, as already approved", 4],
    ]);
    expect(waitingMarks(row("counts"), row("everything"), at("lines")).map((m) => m.setting)).toEqual([
      "anonymous-show",
    ]);
  });

  test("by what the run publishes: a row above its approved level, lowered but still above it, changes nothing", () => {
    const at = (show: "counts" | "lines" | "everything") => publish(collected([], []), row(show)).settings;
    // Opened at Everything, approved at Counts: the run publishes Counts, and still does at Lines.
    expect(ungatedMarks(row("everything"), row("lines"), at("counts"))).toEqual([]);
    // A row never approved isn't published at all, so moving it marks nothing here.
    expect(ungatedMarks(row("everything"), row("counts"), approved)).toEqual([]);
    // A row new in the draft waits (core's anonymous-row), and isn't marked here.
    expect(ungatedMarks(base, row("counts"), approved)).toEqual([]);
    // Above its approved level and lowered below it: the words start from what the run publishes now.
    expect(ungatedMarks(row("everything"), row("counts"), at("lines")).map((m) => [m.kind, m.text, m.number])).toEqual([
      ["less", "Private project 4: Lines to Counts, lowered", 4],
    ]);
    // A row never approved was never published, so dropping it marks nothing.
    expect(ungatedMarks(row("lines"), base, approved)).toEqual([]);
    // A published row the draft drops stops showing.
    expect(ungatedMarks(row("lines"), base, at("lines")).map((m) => [m.kind, m.setting, m.text, m.number])).toEqual([
      ["less", "anonymous-row", "Private project 4: no longer shown", 4],
    ]);
  });
});

describe("ungatedMarks, names and reviews", () => {
  const named = (repos: readonly string[], owners: readonly string[]): ResolvedConfig => ({
    ...base,
    named: { repos, owners },
  });
  const approvedNames = (config: ResolvedConfig) => publish(collected([], []), config).settings;

  test("a published owner or named repo taken off shows less, by place and never its login or ID", () => {
    const both = named([ID.named], ["acme"]);
    const marks = ungatedMarks(both, named([], []), approvedNames(both));
    expect(marks.map((mark) => [mark.kind, mark.setting, mark.item, mark.text])).toEqual([
      ["less", "named-owner", "acme", "Owners shown by name, owner 1: taken off, its public repos count as private"],
      ["less", "named-repo", ID.named, "Private repos shown by name, repo 1: taken off, counted but no longer named"],
    ]);
    expect(marks.some((mark) => mark.text.includes("acme") || mark.text.includes(ID.named))).toBe(false);
  });

  test("one never approved marks nothing when taken off, and one approved before shows more when put back", () => {
    const both = named([ID.named], ["Acme"]);
    // In the file but never approved, so never published.
    expect(ungatedMarks(both, named([], []), approved)).toEqual([]);
    // Approved (in any case), not in the file as opened, and put back: published again without asking.
    const back = ungatedMarks(named([], []), both, approvedNames(named([ID.named], ["acme"])));
    expect(back.map((mark) => [mark.kind, mark.setting, mark.item])).toEqual([
      ["more", "named-owner", "acme"],
      ["more", "named-repo", ID.named],
    ]);
    expect(waitingMarks(named([], []), both, approvedNames(named([ID.named], ["acme"])))).toEqual([]);
  });

  test("a new owner or named repo waits, carrying which one it is for its row", () => {
    const marks = waitingMarks(base, named([ID.named], ["Acme"]), approved);
    expect(marks.map((mark) => [mark.setting, mark.item])).toEqual([
      ["named-repo", ID.named],
      ["named-owner", "acme"],
    ]);
  });

  test("each is numbered by its place in tallied.yml, an owner still waiting ahead of it included", () => {
    // Opened with a new owner, still waiting, ahead of acme, which is approved; acme is taken off.
    const opened = named([ID.named], ["new-one", "acme"]);
    const taken = ungatedMarks(opened, named([ID.named], ["new-one"]), approvedNames(named([ID.named], ["acme"])));
    expect(taken.map((mark) => mark.text)).toEqual([
      "Owners shown by name, owner 2: taken off, its public repos count as private",
    ]);
    // Put back after the waiting one: numbered by its place in the draft.
    const back = ungatedMarks(
      named([], ["new-one"]),
      named([], ["new-one", "Acme"]),
      approvedNames(named([], ["acme"])),
    );
    expect(back.map((mark) => mark.text)).toEqual(["Owners shown by name, owner 2: put back, as already approved"]);
  });

  test("first-review times turned off shows less where published; turned on shows more where approved", () => {
    const times = (on: boolean): ResolvedConfig => ({ ...base, firstReviewTimes: on });
    const timesApproved = approvedNames(times(true));
    expect(ungatedMarks(times(true), times(false), timesApproved).map((mark) => [mark.kind, mark.text])).toEqual([
      ["less", "Publish first-review times: turned off, the times stop publishing"],
    ]);
    expect(ungatedMarks(times(false), times(true), timesApproved).map((mark) => mark.kind)).toEqual(["more"]);
    expect(ungatedMarks(times(false), times(true), approved)).toEqual([]);
  });
});

describe("marksOf, kindsFor and byKind", () => {
  test("a draft's own edits, through Settings' controls", () => {
    const edited = editDraft(draft(), [
      { path: ["countReposYouDontOwn"], value: true },
      { path: ["exclude", 1], value: "vendor/**" },
    ]);
    const marks = marksOf(edited, approved);
    expect(kindsFor(marks, ["countReposYouDontOwn"])).toEqual(["more"]);
    expect(kindsFor(marks, ["exclude"])).toEqual(["less"]);
    expect(byKind(marks).map((group) => group.kind)).toEqual(["more", "less"]);
    // A draft with no changes has no marks.
    expect(marksOf(draft(), approved)).toEqual([]);
  });

  test("a draft edited outside Settings' controls waits, first", () => {
    const edited = editDraft(draft(), [
      { path: ["exclude"] },
      { path: ["named", "repos"], value: [ID.named] },
      { path: ["private", "anonymousRows"], value: [{ id: ID.anon, number: 2, show: "everything" }] },
    ]);
    const marks = marksOf(edited, approved);
    expect(byKind(marks).map((group) => group.kind)).toEqual(["waits", "more"]);
    expect(marks.filter((mark) => mark.kind === "waits").map((mark) => mark.text)).toEqual([
      "Private repos shown by name, repo 1: a new one, its name and figures published",
      "Private project 2: a new anonymous row, showing Everything",
    ]);
  });
});

describe("pullRequestBody", () => {
  test("lists each change under its mark's heading, by place only", () => {
    const edited = editDraft(draft(), [
      { path: ["countReposYouDontOwn"], value: true },
      { path: ["exclude", 1], value: "vendor/**" },
      { path: ["named", "repos"], value: [ID.named] },
      { path: ["private", "showCount"], value: true },
    ]);
    const body = pullRequestBody(marksOf(edited, approved));
    expect(body).toContain("### Waits for approval after merge");
    expect(body).toContain("- Private repos shown by name, repo 1: a new one, its name and figures published");
    expect(body).toContain("- Publish how many private repos: turned on");
    expect(body).toContain('"Approve waiting changes"');
    expect(body).toContain("### Shows more on the next run");
    expect(body).toContain("### Shows less on the next run");
    // An excluded path goes in a code span, so GitHub shows it as typed.
    expect(body).toContain("- Excluded paths: `vendor/**` added, its lines are left out");
    expect(body).toContain("Past days' files keep what they published");
    expect(body).toContain("The next run publishes these without asking.");
    // The headings come in the marks' order.
    const at = (text: string) => body.indexOf(text);
    expect(at("### Waits")).toBeLessThan(at("### Shows more"));
    expect(at("### Shows more")).toBeLessThan(at("### Shows less"));
    for (const id of IDS) expect(body).not.toContain(id);
  });

  test("with no marks, only the lead", () => {
    expect(pullRequestBody([])).toBe(
      "Changed in the dashboard's Settings and checked there as the run checks it. The run uses it once this is merged.",
    );
  });
});

describe("codeSpan", () => {
  test("fences a path by one more backtick than it holds, spaced where it starts or ends with one", () => {
    expect(codeSpan("docs/**")).toBe("`docs/**`");
    expect(codeSpan("a`b")).toBe("``a`b``");
    expect(codeSpan("`x")).toBe("`` `x ``");
  });
});

describe("pullRequestBody's paths", () => {
  const path = (value: string): Mark => ({
    kind: "less",
    setting: "exclude",
    path: value,
    text: `Excluded paths: ${value} added, its lines are left out`,
  });

  test("fences the path itself, not a word of the label it also matches", () => {
    expect(pullRequestBody([path("paths")])).toContain("- Excluded paths: `paths` added");
    expect(pullRequestBody([path("E")])).toContain("- Excluded paths: `E` added");
  });

  test("keeps a path's backticks and dollar signs as typed", () => {
    expect(pullRequestBody([path("a`b")])).toContain("- Excluded paths: ``a`b`` added");
    expect(pullRequestBody([path("$'x/$&")])).toContain("- Excluded paths: `$'x/$&` added");
  });

  test("pads a path that starts and ends with a space, which Markdown would trim", () => {
    expect(codeSpan(" docs ")).toBe("`  docs  `");
    // A space at one end only, or only spaces, Markdown keeps as is.
    expect(codeSpan(" docs")).toBe("` docs`");
    expect(codeSpan("  ")).toBe("`  `");
  });

  test("leaves a mark whose words don't start with its path as they are", () => {
    const odd: Mark = { kind: "less", setting: "exclude", path: "x/**", text: "Something else about x/**" };
    expect(pullRequestBody([odd])).toContain("- Something else about x/**");
  });
});

describe("newMarksText", () => {
  const exclude = (value: string, kind: "more" | "less"): Mark => ({
    kind,
    setting: "exclude",
    path: value,
    text: `Excluded paths: ${value} ${kind === "less" ? "added" : "taken off"}`,
  });
  const others: Mark = { kind: "less", setting: "countReposYouDontOwn", text: "Count repos you don't own turned off" };

  test("says each kind of mark a setting newly has, once", () => {
    expect(newMarksText([], [others])).toBe("Shows less: Count repos you don't own turned off.");
    // Two new marks of one kind on one setting are said once, by the first.
    expect(newMarksText([], [exclude("a/**", "less"), exclude("b/**", "less")])).toBe(
      "Shows less: Excluded paths: a/** added.",
    );
    // A second edit that adds another setting's mark says only that one.
    expect(newMarksText([others], [others, exclude("lib/**", "less")])).toBe(
      "Shows less: Excluded paths: lib/** added.",
    );
  });

  test("says nothing while typing changes a path's mark text but not its kind", () => {
    const typing = [others, exclude("docs/**", "more"), exclude("l", "less")];
    expect(newMarksText(typing, [others, exclude("docs/**", "more"), exclude("li", "less")])).toBe("");
    expect(newMarksText([others], [others])).toBe("");
  });
});
