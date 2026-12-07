import { describe, expect, test } from "bun:test";
import { publish, SCHEMA_VERSION } from "@tallied/core";
import { collected, config } from "../../core/src/publish/publish-test-data.ts";
import { load, readLoaded } from "./load.ts";

const url = new URL("https://octo-cat.github.io/stats/tallied.json");
const answer = (status: number, body = "") => (async () => new Response(body, { status })) as unknown as typeof fetch;
const valid = () => JSON.stringify(publish(collected([], []), config()));
/** A valid file under another schema version: 0.0.1 is older than any Tallied has read since, 99.0.0 newer. */
const versioned = (version: string) => valid().replace(`"${SCHEMA_VERSION}"`, `"${version}"`);

describe("readLoaded", () => {
  test("a published data file reads", () => {
    expect(readLoaded(valid()).ok).toBe(true);
  });

  test("a file from an older or newer Tallied says which, and what to do", () => {
    expect(readLoaded(versioned("0.0.1"))).toMatchObject({
      ok: false,
      problem: "tallied.json is from an older version of Tallied.",
    });
    expect(readLoaded(versioned("99.0.0"))).toMatchObject({
      ok: false,
      problem: "tallied.json is newer than this dashboard.",
    });
  });

  test("anything else is unreadable, and the problem names no value from the file", () => {
    for (const text of ["<html>", "{}", `{"schemaVersion": "${SCHEMA_VERSION}", "secret": "acme/client-app"}`]) {
      const read = readLoaded(text);
      expect(read).toMatchObject({ ok: false, problem: "tallied.json couldn't be read." });
      expect(JSON.stringify(read)).not.toContain("acme");
    }
  });
});

describe("load", () => {
  test("a served file reads; a served page that isn't one doesn't", async () => {
    expect((await load(url, answer(200, valid()))).ok).toBe(true);
    expect(await load(url, answer(200, "<html>"))).toMatchObject({
      ok: false,
      problem: "tallied.json couldn't be read.",
    });
  });

  test("no file yet: says it appears after the first approved run", async () => {
    expect(await load(url, answer(404))).toEqual({
      ok: false,
      problem: "No tallied.json here yet.",
      hint: "It appears after your first run finishes and you approve it. The runs page shows where it stands.",
    });
  });

  test("another error, no connection, or a body cut off: says so, with what to do", async () => {
    expect(await load(url, answer(500))).toMatchObject({ ok: false, problem: "The data file didn't load (HTTP 500)." });
    const offline = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await load(url, offline)).toMatchObject({ ok: false, problem: "The data file couldn't be reached." });
    const cut = (async () => {
      const body = new ReadableStream({
        start(controller) {
          controller.error(new TypeError("connection reset"));
        },
      });
      return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;
    expect(await load(url, cut)).toMatchObject({ ok: false, problem: "The data file stopped loading partway." });
  });
});
