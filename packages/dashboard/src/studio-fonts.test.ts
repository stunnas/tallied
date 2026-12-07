import { describe, expect, test } from "bun:test";
import { statSync } from "node:fs";
import { chooseFace } from "@tallied/render-cards";
import manifest from "../../render-cards/fonts/fonts.json";
import { fontFiles, MAX_FONT_TEXT_LENGTH } from "./studio-fonts.ts";

const geist = chooseFace({ family: "Geist", weight: 400 });
const PAGE = new URL("https://octo-cat.github.io/stats/dashboard/");
const FONTS = new URL("../../render-cards/fonts/", import.meta.url);

interface ManifestFamily {
  readonly folder: string;
  readonly files: readonly { readonly file: string }[];
}

/** A fetch that records each address it's asked for and answers with `respond`'s response, or its error. */
function fakeFetch(asked: string[], respond: () => Response): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    return respond();
  }) as typeof fetch;
}

const sha256 = () => {
  if (geist.sha256 === undefined) throw new Error("Geist has no recorded SHA-256");
  return geist.sha256;
};

describe("fontFiles", () => {
  test("fetches a font by its SHA-256 from the dashboard's fonts folder, once, and decodes it", async () => {
    const asked: string[] = [];
    const fetcher = fakeFetch(asked, () => new Response(btoa("abc")));
    const files = fontFiles(PAGE, fetcher);
    expect(await files(geist.path, sha256())).toEqual(new Uint8Array([97, 98, 99]));
    await files(geist.path, sha256());
    expect(asked).toEqual([`https://octo-cat.github.io/stats/dashboard/fonts/${sha256()}.txt`]);
  });

  test("refuses a SHA-256 that isn't one, without fetching", async () => {
    const asked: string[] = [];
    const fetcher = fakeFetch(asked, () => new Response(""));
    await expect(fontFiles(PAGE, fetcher)("x.ttf", "../../secret")).rejects.toThrow("isn't a SHA-256");
    expect(asked).toEqual([]);
  });

  test("says when a font couldn't be fetched, and tries again next time", async () => {
    const asked: string[] = [];
    let status = 404;
    const fetcher = fakeFetch(asked, () => new Response(btoa("abc"), { status }));
    const files = fontFiles(PAGE, fetcher);
    await expect(files(geist.path, sha256())).rejects.toThrow("a font file couldn't be fetched (HTTP 404)");
    status = 200;
    expect(await files(geist.path, sha256())).toEqual(new Uint8Array([97, 98, 99]));
    expect(asked).toHaveLength(2);
  });

  test("tries again after the network fails", async () => {
    const asked: string[] = [];
    let offline = true;
    const fetcher = fakeFetch(asked, () => {
      if (offline) throw new TypeError("Failed to fetch");
      return new Response(btoa("abc"));
    });
    const files = fontFiles(PAGE, fetcher);
    await expect(files(geist.path, sha256())).rejects.toThrow("Failed to fetch");
    offline = false;
    expect(await files(geist.path, sha256())).toEqual(new Uint8Array([97, 98, 99]));
    expect(asked).toHaveLength(2);
  });

  test("refuses a body that isn't base64, such as a fallback page, and tries again next time", async () => {
    const asked: string[] = [];
    let body = "<html>Not found</html>";
    const fetcher = fakeFetch(asked, () => new Response(body));
    const files = fontFiles(PAGE, fetcher);
    await expect(files(geist.path, sha256())).rejects.toThrow("a font file isn't base64, as the build writes it");
    body = btoa("abc");
    expect(await files(geist.path, sha256())).toEqual(new Uint8Array([97, 98, 99]));
    expect(asked).toHaveLength(2);
  });

  test("refuses a body larger than any font Tallied ships, before decoding it", async () => {
    const fetcher = fakeFetch([], () => new Response("A".repeat(MAX_FONT_TEXT_LENGTH + 4)));
    await expect(fontFiles(PAGE, fetcher)(geist.path, sha256())).rejects.toThrow("larger than any font Tallied ships");
  });

  test("the size limit holds every font Tallied ships, as base64", () => {
    const families = Object.values(manifest.families) as readonly ManifestFamily[];
    expect(families.length).toBeGreaterThan(0);
    for (const { folder, files } of families) {
      for (const { file } of files) {
        const base64Length = Math.ceil(statSync(new URL(`${folder}/${file}`, FONTS)).size / 3) * 4;
        expect([file, base64Length < MAX_FONT_TEXT_LENGTH]).toEqual([file, true]);
      }
    }
  });
});
