import { describe, expect, test } from "bun:test";
import { lookFile, lookFileText } from "@tallied/core";
import { config } from "@tallied/core/test-data";
import { type LookLoaded, loadLook, readLook } from "./studio-look.ts";

const text = (login: string) => lookFileText(lookFile(config(), login));
const page = (href: string) => new URL(href);

describe("readLook", () => {
  test("reads the look on its owner's github.io site, whatever the login's case", () => {
    expect(readLook(text("octo-cat"), page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({ ok: true });
    expect(readLook(text("Octo-Cat"), page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({ ok: true });
  });

  test("refuses a look naming another account than the github.io site's owner", () => {
    expect(readLook(text("someone-else"), page("https://octo-cat.github.io/stats/dashboard/"))).toEqual({
      ok: false,
      problem: "cards/look.json names another account than this site's.",
      hint: "The next run writes it again.",
    });
  });

  test("takes the look's login on a custom domain, where the owner is unknown", () => {
    expect(readLook(text("octo-cat"), page("https://stats.example.com/dashboard/"))).toMatchObject({ ok: true });
  });

  test("refuses a file core's reader refuses, without echoing it", () => {
    const read = readLook(
      '{"schemaVersion":"0.10.0","login":"<script>"}',
      page("https://stats.example.com/dashboard/"),
    );
    expect(read).toEqual({
      ok: false,
      problem: "cards/look.json couldn't be read.",
      hint: "The next run writes it again.",
    });
  });

  test("says to reload for a file from a newer Tallied", () => {
    const newer = text("octo-cat").replace(/"schemaVersion": "[^"]+"/, '"schemaVersion": "99.0.0"');
    expect(readLook(newer, page("https://octo-cat.github.io/stats/dashboard/"))).toMatchObject({
      ok: false,
      hint: "Reload the page: the run that wrote it published its dashboard too.",
    });
  });
});

describe("loadLook", () => {
  const url = new URL("https://octo-cat.github.io/stats/cards/look.json");
  const home = page("https://octo-cat.github.io/stats/dashboard/");
  /** A fetch that records each request's init and answers with `respond`'s response, or throws its error. */
  const fetcher = (respond: () => Response, inits: (RequestInit | undefined)[] = []) =>
    (async (_: RequestInfo | URL, init?: RequestInit) => {
      inits.push(init);
      return respond();
    }) as typeof fetch;

  test("reads a published look, asking past the browser's cache", async () => {
    const inits: (RequestInit | undefined)[] = [];
    expect(
      await loadLook(
        url,
        home,
        fetcher(() => new Response(text("octo-cat")), inits),
      ),
    ).toMatchObject({ ok: true });
    expect(inits).toEqual([{ cache: "no-cache" }]);
  });

  test("says the settings aren't published yet when the file isn't there", async () => {
    expect(
      await loadLook(
        url,
        home,
        fetcher(() => new Response("", { status: 404 })),
      ),
    ).toMatchObject({
      ok: false,
      problem: "The card settings aren't published yet.",
    });
  });

  test("says to reload when the site answers with another error", async () => {
    expect(
      await loadLook(
        url,
        home,
        fetcher(() => new Response("", { status: 500 })),
      ),
    ).toEqual({
      ok: false,
      problem: "cards/look.json couldn't be fetched.",
      hint: "Reload the page.",
    });
  });

  test("says to check the connection when the fetch fails, or the body breaks off", async () => {
    const offline: LookLoaded = {
      ok: false,
      problem: "cards/look.json couldn't be fetched.",
      hint: "Check the connection and reload the page.",
    };
    const failing = fetcher(() => {
      throw new TypeError("Failed to fetch");
    });
    expect(await loadLook(url, home, failing)).toEqual(offline);
    const broken = new ReadableStream({
      start(controller) {
        controller.error(new TypeError("network error"));
      },
    });
    expect(
      await loadLook(
        url,
        home,
        fetcher(() => new Response(broken)),
      ),
    ).toEqual(offline);
  });
});
