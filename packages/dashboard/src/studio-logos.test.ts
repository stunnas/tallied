import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { logoSource, MAX_LOGO_BYTES } from "./studio-logos.ts";

const PAGE = new URL("https://octo-cat.github.io/stats/dashboard/");
const RUST = `${JSON.stringify({ brand: "Rust", color: "mono", path: "M0 0h24v24H0z" })}\n`;
const GO = `${JSON.stringify({ brand: "Go", color: "chart", path: "M1 1h2v2H1z" })}\n`;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const FILES = { Rust: sha(RUST), Go: sha(GO), Zig: sha("zig") };

/** A fetch that records each address and answers from `bodies` by file name, or with a 404. */
function fetcher(asked: string[], bodies: Readonly<Record<string, string>>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    const name = String(input).split("/").at(-1) ?? "";
    return Object.hasOwn(bodies, name) ? new Response(bodies[name]) : new Response("", { status: 404 });
  }) as typeof fetch;
}

describe("logoSource", () => {
  test("fetches the logos of the data file's languages only, by SHA-256, and reads each", async () => {
    const asked: string[] = [];
    const logos = await logoSource(
      PAGE,
      FILES,
      fetcher(asked, { [`${sha(RUST)}.json`]: RUST, [`${sha(GO)}.json`]: GO }),
    )(["Rust", "TypeScript", "Go"]);
    expect(logos).toEqual({ Rust: JSON.parse(RUST), Go: JSON.parse(GO) });
    expect(asked.sort()).toEqual([`${PAGE.href}logos/${sha(RUST)}.json`, `${PAGE.href}logos/${sha(GO)}.json`].sort());
  });

  test("fetches a logo two languages share once", async () => {
    const asked: string[] = [];
    const logos = await logoSource(
      PAGE,
      { Rust: sha(RUST), "Rust (2)": sha(RUST) },
      fetcher(asked, { [`${sha(RUST)}.json`]: RUST }),
    )(["Rust", "Rust (2)"]);
    expect(Object.keys(logos).sort()).toEqual(["Rust", "Rust (2)"]);
    expect(asked).toHaveLength(1);
  });

  test("fetches each logo once for the page's life, and again only after a failure", async () => {
    const asked: string[] = [];
    let body = "";
    const source = logoSource(PAGE, FILES, (async (input: RequestInfo | URL) => {
      asked.push(String(input));
      return body === "" ? new Response("", { status: 503 }) : new Response(body);
    }) as typeof fetch);
    await expect(source(["Rust"])).rejects.toThrow("HTTP 503");
    body = RUST;
    expect(await source(["Rust"])).toEqual({ Rust: JSON.parse(RUST) });
    expect(await source(["Rust"])).toEqual({ Rust: JSON.parse(RUST) });
    expect(asked).toHaveLength(2);
  });

  test("asks for nothing when no language has a logo", async () => {
    const asked: string[] = [];
    expect(await logoSource(PAGE, FILES, fetcher(asked, {}))(["TypeScript"])).toEqual({});
    expect(asked).toEqual([]);
  });

  test("refuses a logo whose bytes aren't the ones Tallied ships", async () => {
    const changed = RUST.replace("M0 0", "M9 9");
    await expect(logoSource(PAGE, FILES, fetcher([], { [`${sha(RUST)}.json`]: changed }))(["Rust"])).rejects.toThrow(
      "isn't the logo Tallied ships (its SHA-256 differs)",
    );
  });

  test("refuses a logo that couldn't be fetched, or is larger than any Tallied ships", async () => {
    await expect(logoSource(PAGE, FILES, fetcher([], {}))(["Rust"])).rejects.toThrow(
      "a logo file couldn't be fetched (HTTP 404)",
    );
    const huge = "x".repeat(MAX_LOGO_BYTES + 1);
    await expect(logoSource(PAGE, FILES, fetcher([], { [`${sha(RUST)}.json`]: huge }))(["Rust"])).rejects.toThrow(
      "larger than any logo Tallied ships",
    );
  });

  test("refuses a recorded value that isn't a SHA-256, without fetching", async () => {
    const asked: string[] = [];
    await expect(logoSource(PAGE, { Rust: "../../secret" }, fetcher(asked, {}))(["Rust"])).rejects.toThrow(
      "isn't a SHA-256",
    );
    expect(asked).toEqual([]);
  });

  test("the size limit holds every logo Tallied ships", async () => {
    const { LANGUAGE_LOGOS } = await import("@tallied/render-cards");
    for (const [language, logo] of Object.entries(LANGUAGE_LOGOS)) {
      expect([language, `${JSON.stringify(logo)}\n`.length < MAX_LOGO_BYTES]).toEqual([language, true]);
    }
  });
});
