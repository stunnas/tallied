import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

  test("the lookup agrees with a plain scan at every range's first and last code point, and just outside them", () => {
    const scan = (cp: number) => REMOTE_FONTS.find((font) => font.covers.some(([a, b]) => cp >= a && cp <= b));
    for (const font of REMOTE_FONTS) {
      for (const [first, last] of font.covers) {
        for (const cp of [first - 1, first, last, last + 1]) expect(remoteFor(cp)?.family).toBe(scan(cp)?.family);
      }
    }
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

  test("downloads again when the kept copy was changed, or is a link rather than a file", async () => {
    const changed = bytes.slice();
    changed[100] = (changed[100] ?? 0) ^ 0xff;
    const plant: ((dir: string, file: string) => void)[] = [
      (_dir, file) => writeFileSync(file, "not a font"),
      // The same size, so only the hash tells.
      (_dir, file) => writeFileSync(file, changed),
      // A link to the right bytes is still not used: a cached copy must be a file of its own.
      (dir, file) => {
        writeFileSync(join(dir, "elsewhere.ttf"), bytes);
        try {
          symlinkSync(join(dir, "elsewhere.ttf"), file);
        } catch (error) {
          // Windows makes links only with Developer Mode on; without one, there's nothing to plant.
          if ((error as { code?: string }).code !== "EPERM") throw error;
        }
      },
    ];
    for (const write of plant) {
      const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
      try {
        write(dir, join(dir, `${font.sha256}.ttf`));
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
    }
  });

  test("says why bytes aren't the pinned file", () => {
    expect(remoteProblem(font, bytes)).toBeUndefined();
    expect(remoteProblem(font, bytes.subarray(1))).toContain(`not the pinned ${font.size}`);
    const changed = bytes.slice();
    changed[100] = (changed[100] ?? 0) ^ 0xff;
    expect(remoteProblem(font, changed)).toContain("SHA-256");
  });

  /** A body with no content-length, streamed in two chunks. */
  const streamed = (chunks: Uint8Array[]) =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk);
          controller.close();
        },
      }),
    );

  test("takes a body with no stated length, and stops one that runs past the pinned size", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      const cacheDir = pathToFileURL(`${dir}/`);
      const halves = [bytes.subarray(0, 1000), bytes.subarray(1000)];
      expect(await githubSource({ cacheDir, fetch: async () => streamed(halves) }).get(font)).toEqual(bytes);
      rmSync(join(dir, `${font.sha256}.ttf`));
      const longer = githubSource({ cacheDir, fetch: async () => streamed([bytes, new Uint8Array(10)]) });
      await expect(longer.get(font)).rejects.toThrow(`passed the pinned ${font.size} bytes`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("takes a compressed body whose stated length isn't the file's", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      const response = () =>
        new Response(bytes, {
          headers: { "content-encoding": "gzip", "content-length": String(bytes.byteLength - 500) },
        });
      expect(
        await githubSource({ cacheDir: pathToFileURL(`${dir}/`), fetch: async () => response() }).get(font),
      ).toEqual(bytes);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("says when the cache can't be read or written, and leaves no partial file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      // A cache "folder" that's a file can't be read from.
      writeFileSync(join(dir, "not-a-folder"), "");
      await expect(
        githubSource({ cacheDir: pathToFileURL(`${dir}/not-a-folder/`), fetch: async () => ok(bytes) }).get(font),
      ).rejects.toThrow(`reading the cached ${font.family} failed`);
      // A folder where the font should go can't be replaced by it.
      mkdirSync(join(dir, "cache", `${font.sha256}.ttf`, "taken"), { recursive: true });
      await expect(
        githubSource({ cacheDir: pathToFileURL(`${dir}/cache/`), fetch: async () => ok(bytes) }).get(font),
      ).rejects.toThrow(`keeping the downloaded ${font.family} failed`);
      expect(readdirSync(join(dir, "cache"))).toEqual([`${font.sha256}.ttf`]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("names the font when the network fails, keeping the cause", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      const cause = new Error("The operation timed out.");
      const source = githubSource({
        cacheDir: pathToFileURL(`${dir}/`),
        fetch: async (_url, init) => {
          expect(init.signal).toBeInstanceOf(AbortSignal);
          throw cause;
        },
      });
      const failure = (await source.get(font).catch((error: Error) => error)) as Error;
      expect(failure.message).toBe(`downloading ${font.family} failed: The operation timed out.`);
      expect(failure.cause).toBe(cause);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("fetches a font once when it's asked for twice at the same time, and again after a failure", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tallied-remote-"));
    try {
      let fetched = 0;
      let fail = true;
      const source = githubSource({
        cacheDir: pathToFileURL(`${dir}/`),
        fetch: async () => {
          fetched += 1;
          return fail ? new Response("no", { status: 503 }) : ok(bytes);
        },
      });
      await expect(source.get(font)).rejects.toThrow("downloading");
      fail = false;
      const [a, b] = await Promise.all([source.get(font), source.get(font)]);
      expect(a).toEqual(bytes);
      expect(b).toBe(a);
      expect(fetched).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
