import { describe, expect, test } from "bun:test";
import { SCHEMA_VERSION } from "@tallied/core";
import { type Baseline, fetchBaseline } from "./baseline.ts";
import { readRun } from "./read-run.ts";

const API = "https://api.github.test";
const PAGES = `${API}/repos/octo-cat/stats/pages`;
const SITE = "https://octo-cat.github.io/stats/";
const FILE = `${SITE}tallied.json`;

/** A valid deployed data file, as an approved run publishes it. */
async function deployedText(): Promise<string> {
  const result = await readRun({
    configText: `schemaVersion: ${SCHEMA_VERSION}\nsources:\n  - label: s1\n    kind: github\n    secret: TALLIED_SOURCE_1\n`,
    configName: "tallied.yml",
    now: new Date("2026-12-01T06:00:00Z"),
    talliedOwner: "octo-cat",
    approved: undefined,
    approveWidening: true,
  });
  if (!result.ok) throw new Error(result.problems.join("\n"));
  return result.files[0]?.text ?? "";
}

const DEPLOYED = await deployedText();

/** A response as fetch gives it after redirects: `url` is where it landed. */
function landedAt(url: string, response: Response): Response {
  Object.defineProperty(response, "url", { value: url });
  return response;
}

interface Call {
  readonly url: string;
  readonly headers: Record<string, string>;
}

/** A fetch that answers by URL without its query string, recording every call. */
function fakeFetch(answers: Record<string, () => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    const answer = answers[url.split("?")[0] ?? url];
    if (answer === undefined) throw new TypeError("fetch failed");
    return answer();
  }) as typeof fetch;
  return { fn, calls };
}

const pagesOk = () => Response.json({ html_url: SITE });
const fileOk = () => new Response(DEPLOYED);

async function run(answers: Record<string, () => Response | Promise<Response>>, extra: { maxBytes?: number } = {}) {
  const fake = fakeFetch(answers);
  const baseline = await fetchBaseline({
    apiUrl: API,
    repository: "octo-cat/stats",
    token: "ghs_test",
    fetch: fake.fn,
    cacheKey: "123",
    ...extra,
  });
  return { baseline, calls: fake.calls };
}

const reasonOf = (b: Baseline) => (b.outcome === "found" ? "" : b.reason);

describe("fetchBaseline finds", () => {
  test("the site through the Pages API, then reads and checks its tallied.json", async () => {
    const { baseline, calls } = await run({ [PAGES]: pagesOk, [FILE]: fileOk });
    expect(baseline.outcome === "found" && baseline.file.settings.sources.map((s) => s.label)).toEqual(["s1"]);
    expect(calls.map((c) => c.url)).toEqual([PAGES, `${FILE}?run=123`]);
  });

  test("with the token sent to the API only, never to the site", async () => {
    const { calls } = await run({ [PAGES]: pagesOk, [FILE]: fileOk });
    expect(calls[0]?.headers.authorization).toBe("Bearer ghs_test");
    expect(calls[1]?.headers.authorization).toBeUndefined();
  });

  test("under a site address without a trailing slash", async () => {
    const { baseline, calls } = await run({
      [PAGES]: () => Response.json({ html_url: "https://stats.example.com/tally" }),
      "https://stats.example.com/tally/tallied.json": fileOk,
    });
    expect(baseline.outcome).toBe("found");
    expect(calls[1]?.url).toStartWith("https://stats.example.com/tally/tallied.json?");
    // The site's address, ending in "/", for the cards' README snippet.
    expect(baseline.outcome === "found" && baseline.site).toBe("https://stats.example.com/tally/");
  });

  test("through a redirect that stays on the site's HTTPS host", async () => {
    const { baseline } = await run({
      [PAGES]: pagesOk,
      [FILE]: () => landedAt("https://octo-cat.github.io/stats/v2/tallied.json", new Response(DEPLOYED)),
    });
    expect(baseline.outcome).toBe("found");
  });
});

describe("fetchBaseline is absent, a first setup, when", () => {
  test.each<[string, Record<string, () => Response>, string]>([
    ["the repo has no Pages site", { [PAGES]: () => new Response("", { status: 404 }) }, "no Pages site"],
    [
      "the site has no tallied.json yet",
      { [PAGES]: pagesOk, [FILE]: () => new Response("", { status: 404 }) },
      "no tallied.json yet",
    ],
  ])("%s", async (_name, answers, reason) => {
    const { baseline } = await run(answers);
    expect(baseline.outcome).toBe("absent");
    expect(reasonOf(baseline)).toContain(reason);
  });

  test("and the site's address is kept when the site exists, and left out when it doesn't", async () => {
    const empty = await run({ [PAGES]: pagesOk, [FILE]: () => new Response("", { status: 404 }) });
    expect(empty.baseline.outcome === "absent" && empty.baseline.site).toBe(SITE);
    const none = await run({ [PAGES]: () => new Response("", { status: 404 }) });
    expect(none.baseline.outcome === "absent" && none.baseline.site).toBeUndefined();
  });
});

describe("fetchBaseline fails, keeping what was approved, when", () => {
  test.each<[string, Record<string, () => Response | Promise<Response>>, string]>([
    ["the API answers an error", { [PAGES]: () => new Response("", { status: 500 }) }, "Pages API answered 500"],
    ["the API answer isn't JSON", { [PAGES]: () => new Response("<html>") }, "Pages API answer wasn't JSON"],
    ["the API gives no address", { [PAGES]: () => Response.json({}) }, "no HTTPS address"],
    [
      "the site isn't HTTPS",
      { [PAGES]: () => Response.json({ html_url: "http://octo-cat.github.io/stats/" }) },
      "no HTTPS address",
    ],
    [
      "the site answers an error",
      { [PAGES]: pagesOk, [FILE]: () => new Response("", { status: 503 }) },
      "answered 503",
    ],
    [
      "the site redirects to http",
      { [PAGES]: pagesOk, [FILE]: () => landedAt("http://octo-cat.github.io/stats/tallied.json", new Response("{}")) },
      "off its HTTPS host",
    ],
    [
      "the site redirects to another host",
      {
        [PAGES]: pagesOk,
        [FILE]: () => landedAt("https://elsewhere.example/tallied.json", new Response(DEPLOYED)),
      },
      "off its HTTPS host",
    ],
    [
      "the file is from an older data-file version",
      { [PAGES]: pagesOk, [FILE]: () => new Response(DEPLOYED.replace(`"${SCHEMA_VERSION}"`, '"0.0.1"')) },
      "doesn't pass the data-file reader",
    ],
    [
      "the file isn't a data file",
      { [PAGES]: pagesOk, [FILE]: () => new Response('{"nope":1}') },
      "doesn't pass the data-file reader",
    ],
    ["the API can't be reached", {}, "Pages API request failed"],
    ["the site can't be reached", { [PAGES]: pagesOk }, "tallied.json request failed"],
    [
      "a request times out",
      {
        [PAGES]: () => {
          throw new DOMException("The operation timed out.", "TimeoutError");
        },
      },
      "Pages API timed out",
    ],
  ])("%s", async (_name, answers, reason) => {
    const { baseline } = await run(answers);
    expect(baseline.outcome).toBe("failed");
    expect(reasonOf(baseline)).toContain(reason);
  });

  test("the file is over the size limit, and reading stops once it passes", async () => {
    let pulled = 0;
    const chunk = new Uint8Array(8);
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        if (pulled > 100) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const { baseline } = await run({ [PAGES]: pagesOk, [FILE]: () => new Response(body) }, { maxBytes: 20 });
    expect(baseline.outcome).toBe("failed");
    expect(reasonOf(baseline)).toContain("over 20 bytes");
    expect(pulled).toBeLessThan(10);
  });
});
