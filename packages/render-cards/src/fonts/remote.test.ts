import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import local from "../../fonts/fonts.json";
import {
  githubSource,
  REMOTE_COMMIT,
  REMOTE_FONTS,
  type RemoteFont,
  remoteFor,
  remoteProblem,
  remoteUrl,
} from "./remote.ts";

const FIXTURES = new URL("./fixtures/", import.meta.url);
const fixture = (folder: string) => new Uint8Array(readFileSync(new URL(`${folder}.ttf`, FIXTURES)));

/** A remote font pinned to a fixture's bytes, so the downloader can be tested without the real 50 MB. */
function pinnedTo(bytes: Uint8Array): RemoteFont {
  const base = REMOTE_FONTS[0];
  if (base === undefined) throw new Error("no remote fonts");
  return { ...base, size: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
}

const ok = (bytes: Uint8Array, length = bytes.byteLength) =>
  new Response(bytes, { status: 200, headers: { "content-length": String(length) } });

describe("the remote fonts", () => {
  test("are pinned at the same google/fonts commit as the fonts in the repo", () => {
    expect(REMOTE_COMMIT).toBe(local.source.commit);
  });

  test("each has a size, hashes and a weight axis, and covers ranges that are sorted and taken by no other", () => {
    const taken: [number, number][] = [];
    for (const font of REMOTE_FONTS) {
      expect(font.size).toBeGreaterThan(0);
      expect(font.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(font.gitBlob).toMatch(/^[0-9a-f]{40}$/);
      expect(Object.keys(font.axes)).toContain("wght");
      let last = -1;
      for (const [first, end] of font.covers) {
        expect(first).toBeGreaterThan(last);
        expect(end).toBeGreaterThanOrEqual(first);
        last = end;
        for (const [a, b] of taken) expect(end < a || first > b).toBe(true);
      }
      taken.push(...font.covers.map(([a, b]) => [a, b] as [number, number]));
    }
  });

  test("a character goes to the first font in order that covers it", () => {
    const family = (char: string) => remoteFor(char.codePointAt(0) ?? 0)?.family;
    expect(family("م")).toBe("Noto Sans Arabic");
    expect(family("ש")).toBe("Noto Sans Hebrew");
    expect(family("漢")).toBe("Noto Sans SC");
    expect(family("한")).toBe("Noto Sans KR");
    expect(family("😀")).toBe("Noto Emoji");
    expect(remoteFor(0x10fffd)).toBeUndefined();
  });

  test("are fetched from google/fonts at the pinned commit", () => {
    const sc = REMOTE_FONTS.find((font) => font.family === "Noto Sans SC");
    expect(sc === undefined ? "" : remoteUrl(sc)).toBe(
      `https://raw.githubusercontent.com/google/fonts/${REMOTE_COMMIT}/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf`,
    );
  });
});

describe("downloading a remote font", () => {
  const bytes = fixture("notosanshebrew");
  const font = pinnedTo(bytes);

  test("checks the download against its pin, and keeps it, so a second get doesn't fetch", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      const urls: string[] = [];
      const source = githubSource({
        cacheDir: pathToFileURL(`${dir}/`),
        fetch: async (url) => {
          urls.push(url);
          return ok(bytes);
        },
      });
      expect(await source.get(font)).toEqual(bytes);
      expect(await source.get(font)).toEqual(bytes);
      expect(urls).toEqual([remoteUrl(font)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("refuses a download that isn't the pinned file, and keeps none of it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      const cacheDir = pathToFileURL(`${dir}/`);
      const changed = bytes.slice();
      changed[100] = (changed[100] ?? 0) ^ 0xff;
      await expect(githubSource({ cacheDir, fetch: async () => ok(changed) }).get(font)).rejects.toThrow(
        "not the pinned",
      );
      await expect(
        githubSource({ cacheDir, fetch: async () => ok(bytes, bytes.byteLength + 1) }).get(font),
      ).rejects.toThrow(`not the pinned ${font.size}`);
      await expect(
        githubSource({ cacheDir, fetch: async () => new Response("no", { status: 404 }) }).get(font),
      ).rejects.toThrow("HTTP 404");
      expect(() => readFileSync(join(dir, `${font.sha256}.ttf`))).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("downloads again when the kept copy was changed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      writeFileSync(join(dir, `${font.sha256}.ttf`), "not a font");
      let fetched = 0;
      const source = githubSource({
        cacheDir: pathToFileURL(`${dir}/`),
        fetch: async () => {
          fetched += 1;
          return ok(bytes);
        },
      });
      expect(await source.get(font)).toEqual(bytes);
      expect(fetched).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("says why bytes aren't the pinned file", () => {
    expect(remoteProblem(font, bytes)).toBeUndefined();
    expect(remoteProblem(font, bytes.subarray(1))).toContain(`not the pinned ${font.size}`);
  });
});
