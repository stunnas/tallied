import { describe, expect, test } from "bun:test";
import { type DataFile, publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config } from "@tallied/core/test-data";
import { liveOf, readLive } from "./help-live.ts";
import { nextPublish, placeOf, type Setup, setupOf, toDo } from "./help-setup.ts";
import { TOPICS } from "./help-topics.ts";

/** Just the fields Help reads. */
const file = (over: Partial<DataFile> = {}) =>
  ({
    generatedAt: "2026-12-16T11:18:00Z",
    timezone: "America/New_York",
    timezoneSet: true,
    settings: { sources: [{}, {}], namedRepos: [] },
    ...over,
  }) as unknown as DataFile;

const NOW = new Date("2026-12-16T15:00:00Z"); // 10:00 in New York

describe("Help's facts about the reader's page", () => {
  test("come from tallied.json for anyone, and say nothing while it's unread", () => {
    expect(setupOf(undefined, undefined, NOW)).toEqual({});
    const setup = setupOf(file(), undefined, NOW);
    expect(setup.published?.text).toBe("Updated 3 hours ago");
    expect(setup.published?.stale).toBe(false);
    expect(setup.timezone).toEqual({ name: "America/New_York", set: true });
    expect(setup.sources).toBe(2);
    expect(setup.named).toBe(0);
    expect(setup.live).toBeUndefined();
  });

  test("count a late page and each waiting change as things to do", () => {
    const late = setupOf(file({ generatedAt: "2026-12-13T11:18:00Z" }), undefined, NOW);
    expect(late.published?.stale).toBe(true);
    expect(toDo(late)).toBe(1);
    expect(toDo({ ...late, live: { hour: 6, timezone: "UTC", refused: false, waiting: ["a", "b"] } })).toBe(3);
    expect(toDo(setupOf(file(), undefined, NOW))).toBe(0);
    expect(toDo({ live: { hour: 6, timezone: "UTC", refused: true, waiting: undefined } })).toBe(1);
  });

  test("say when it next publishes, once tallied.yml gives the hour", () => {
    const at = (hour: number, generatedAt: string): Setup =>
      setupOf(file({ generatedAt }), { hour, timezone: "America/New_York", refused: false, waiting: [] }, NOW);
    // Published at 06:18 today, so tomorrow.
    expect(nextPublish(at(6, "2026-12-16T11:18:00Z"), NOW)).toBe("Tomorrow, from 06:00");
    // 22:00 hasn't come yet today, and it last published yesterday after 22:00.
    expect(nextPublish(at(22, "2026-12-16T03:18:00Z"), NOW)).toBe("Today, from 22:00");
    // Today's 08:00 came two hours ago and nothing has published since: the catch-up wakes still can.
    expect(nextPublish(at(8, "2026-12-15T13:18:00Z"), NOW)).toBe("Due now, from 08:00");
    // Today's 06:00 came four hours ago with nothing since: past the catch-up window, so the run waits for tomorrow's.
    expect(nextPublish(at(6, "2026-12-15T11:18:00Z"), NOW)).toBe("Tomorrow, from 06:00");
    expect(nextPublish(setupOf(file(), undefined, NOW), NOW)).toBeUndefined();
    // With tallied.json unread there's no publish to go by, so inside the window it's due, as the run decides.
    const unread = setupOf(undefined, { hour: 8, timezone: "America/New_York", refused: false, waiting: [] }, NOW);
    expect(nextPublish(unread, NOW)).toBe("Due now, from 08:00");
    // A tallied.yml the run would refuse: nothing publishes until it's fixed, so there's no next publish to name.
    const refused = setupOf(file(), { hour: 6, timezone: "UTC", refused: true, waiting: undefined }, NOW);
    expect(nextPublish(refused, NOW)).toBeUndefined();
  });

  test("leave out when it published if tallied.json's date can't be read", () => {
    expect(setupOf(file({ generatedAt: "not a date" }), undefined, NOW).published).toBeUndefined();
  });

  test("name a time zone by its place", () => {
    expect(placeOf("America/New_York")).toBe("New York");
    expect(placeOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(placeOf("UTC")).toBe("UTC");
  });
});

describe("Help's facts from tallied.yml", () => {
  const approved = publish(collected([], []), config()).settings;
  const yml = (more = "") =>
    `schemaVersion: ${SCHEMA_VERSION}\nsources:\n  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }\n${more}`;

  test("read the hour and time zone, defaults included", () => {
    expect(liveOf(yml(), approved)).toEqual({ hour: 6, timezone: "UTC", refused: false, waiting: [] });
    const set = liveOf(yml("timezone: Europe/Paris\nschedule: { hour: 22 }\n"), approved);
    expect([set.hour, set.timezone]).toEqual([22, "Europe/Paris"]);
  });

  test("list what's waiting, as the Overview's Approve and run does", () => {
    const more = liveOf(yml("  - { label: s2, kind: github, secret: TALLIED_SOURCE_2 }\n"), approved);
    expect(more.waiting).toEqual(["/sources/1: a new source"]);
  });

  test("can't tell what's waiting without tallied.json's approved settings", () => {
    expect(liveOf(yml(), undefined).waiting).toBeUndefined();
  });

  test("mark a tallied.yml the run would refuse, with the default hour in UTC", () => {
    expect(liveOf("sources: 3\n", approved)).toEqual({ hour: 6, timezone: "UTC", refused: true, waiting: undefined });
  });
});

describe("Reading tallied.yml with the sign-in", () => {
  const site = { owner: "octo", repo: "stats" };
  const session = { token: "made-up" } as unknown as Parameters<typeof readLive>[1];
  const answer = (status: number, body: string) =>
    (async () => new Response(body, { status })) as unknown as typeof fetch;

  test("gives the facts when GitHub answers", async () => {
    const text = `schemaVersion: ${SCHEMA_VERSION}\nsources:\n  - { label: s1, kind: github, secret: TALLIED_SOURCE_1 }\nschedule: { hour: 9 }\n`;
    const read = await readLive(site, session, undefined, answer(200, text));
    expect(read.ok && read.live.hour).toBe(9);
  });

  test("signs out when GitHub refuses the token, and carries on without it, saying why, on any other failure", async () => {
    expect(await readLive(site, session, undefined, answer(401, "{}"))).toMatchObject({ ok: false, signedOut: true });
    const failed = await readLive(site, session, undefined, answer(500, "{}"));
    expect(failed).toMatchObject({ ok: false, signedOut: false });
    expect(failed.ok ? "" : failed.problem).not.toBe("");
  });
});

describe("Contents badges", () => {
  const badge = (topic: string, setup: Setup) => TOPICS.find((t) => t.id === topic)?.badge?.(setup);

  test("mark a late page, private names and things to do, and say nothing while the setup is unknown", () => {
    const late = setupOf(file({ generatedAt: "2026-12-13T11:18:00Z" }), undefined, NOW);
    expect(badge("schedule", late)).toEqual({ text: "Late", tone: "warn" });
    expect(badge("schedule", setupOf(file(), undefined, NOW))).toEqual({ text: "On time", tone: "ok" });
    expect(badge("privacy", setupOf(file(), undefined, NOW))?.text).toBe("Names hidden");
    const named = file({ settings: { sources: [{}], namedRepos: [{}, {}] } } as unknown as Partial<DataFile>);
    expect(badge("privacy", setupOf(named, undefined, NOW))?.text).toBe("2 named");
    expect(badge("trouble", late)).toEqual({ text: "1 to do", tone: "warn" });
    for (const topic of TOPICS) expect([topic.id, topic.badge?.({})]).toEqual([topic.id, undefined]);
  });
});

describe("On your page lines", () => {
  const say = (topic: string, section: string, setup: Setup) =>
    TOPICS.find((t) => t.id === topic)
      ?.sections.find((s) => s.id === section)
      ?.blocks.flatMap((b) => (b.kind === "mine" || b.kind === "warn" ? [b.say(setup)] : []))
      .filter((line) => line !== undefined);

  test("are left out while the setup is unknown", () => {
    for (const topic of TOPICS)
      for (const section of topic.sections)
        expect([topic.id, section.id, say(topic.id, section.id, {})]).toEqual([topic.id, section.id, []]);
  });

  test("say the reader's time zone, hour and private names", () => {
    const setup = setupOf(file(), { hour: 6, timezone: "America/New_York", refused: false, waiting: [] }, NOW);
    expect(say("numbers", "tz", setup)).toEqual(["Your days count in America/New_York."]);
    expect(say("schedule", "day", setup)?.[0]).toStartWith("You publish from 06:00 in New York.");
    expect(say("privacy", "private", setup)).toEqual([
      "Your private work is counted, and none of it is shown by name.",
    ]);
    expect(say("numbers", "tz", setupOf(file({ timezoneSet: false, timezone: "UTC" }), undefined, NOW))).toEqual([
      "You haven't set a time zone, so your days count in UTC.",
    ]);
  });

  test("warn of waiting changes and a refused tallied.yml", () => {
    const waiting = setupOf(file(), { hour: 6, timezone: "UTC", refused: false, waiting: ["a new source, s2"] }, NOW);
    expect(say("trouble", "waiting", waiting)?.[0]).toStartWith(
      "1 change waiting for your approval: a new source, s2.",
    );
    const refused = setupOf(file(), { hour: 6, timezone: "UTC", refused: true, waiting: undefined }, NOW);
    expect(say("trouble", "missing", refused)?.[1]).toStartWith("The run would refuse your tallied.yml");
    // Its fallback hour isn't the owner's, so Schedule doesn't call it theirs.
    expect(say("schedule", "day", refused)?.join(" ") ?? "").not.toContain("You publish from");
  });
});
