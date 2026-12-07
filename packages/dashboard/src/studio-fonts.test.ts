import { afterEach, describe, expect, test } from "bun:test";
import { chooseFace } from "@tallied/render-cards";
import { fontFiles } from "./studio-fonts.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const geist = chooseFace({ family: "Geist", weight: 400 });
const PAGE = new URL("https://octo-cat.github.io/stats/dashboard/");

/** A fetch that answers with `body` and records each address it's asked for. */
function fakeFetch(asked: string[], respond: () => Response) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return respond();
  }) as typeof fetch;
}

describe("fontFiles", () => {
  test("fetches a font by its SHA-256 from the dashboard's fonts folder, once, and decodes it", async () => {
    const asked: string[] = [];
    fakeFetch(asked, () => new Response(btoa("abc")));
    const files = fontFiles(PAGE);
    expect(await files(geist.path)).toEqual(new Uint8Array([97, 98, 99]));
    await files(geist.path);
    expect(asked).toEqual([`https://octo-cat.github.io/stats/dashboard/fonts/${geist.sha256}.txt`]);
  });

  test("refuses a path that isn't a font Tallied ships, without fetching", async () => {
    const asked: string[] = [];
    fakeFetch(asked, () => new Response(""));
    await expect(fontFiles(PAGE)("../../secret.txt")).rejects.toThrow("isn't a font Tallied ships");
    expect(asked).toEqual([]);
  });

  test("says when a font couldn't be fetched, and tries again next time", async () => {
    const asked: string[] = [];
    let status = 404;
    fakeFetch(asked, () => new Response(btoa("abc"), { status }));
    const files = fontFiles(PAGE);
    await expect(files(geist.path)).rejects.toThrow("a font file couldn't be fetched (HTTP 404)");
    status = 200;
    expect(await files(geist.path)).toEqual(new Uint8Array([97, 98, 99]));
    expect(asked).toHaveLength(2);
  });
});
