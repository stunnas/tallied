import { describe, expect, test } from "bun:test";
import { FakeGitHub, fakeLogo, loggedStatus, publishedFor } from "./fake-github.ts";
import { browserCommand, type Io, isTimezone, main, nameProblem, parseArgs, staysOnSite } from "./main.ts";

/** A terminal that answers from a list (undefined: no terminal), and GitHub in memory. */
function io(answers: (string | undefined)[] = [], gh = true) {
  const github = new FakeGitHub();
  const asked: string[] = [];
  const lines: string[] = [];
  const fake: Io = {
    ask: async (question) => {
      asked.push(question);
      return answers.shift();
    },
    say: (line) => lines.push(line),
    api: github.api,
    localZone: () => "America/Chicago",
    hasGh: async () => gh,
  };
  return { fake, github, asked, lines, out: () => lines.join("\n") };
}

describe("parseArgs", () => {
  test("takes a name, --timezone and --yes", () => {
    expect(parseArgs([])).toEqual({ ok: true, options: { yes: false } });
    expect(parseArgs(["--timezone=Asia/Tokyo"])).toEqual({ ok: true, options: { timezone: "Asia/Tokyo", yes: false } });
    expect(parseArgs(["mine", "--timezone", "Asia/Tokyo", "-y"])).toEqual({
      ok: true,
      options: { name: "mine", timezone: "Asia/Tokyo", yes: true },
    });
  });

  test("refuses an unknown option, a second name and --timezone with nothing after it", () => {
    expect(parseArgs(["--force"])).toEqual({ ok: false, problem: "Unknown option --force." });
    expect(parseArgs(["a", "b"])).toEqual({ ok: false, problem: "One repo name only: got a and b." });
    expect(parseArgs(["--timezone"]).ok).toBe(false);
    expect(parseArgs(["--timezone="]).ok).toBe(false);
  });
});

describe("checks", () => {
  test("a repo name GitHub takes", () => {
    for (const name of ["stats", "my.stats", "a_b-c", "x".repeat(100)]) expect(nameProblem(name)).toBeUndefined();
    for (const name of ["", "my stats", "a/b", "x".repeat(101), ".", ".."]) expect(nameProblem(name)).toBeString();
  });

  test("a time zone this computer knows", () => {
    expect(isTimezone("Europe/Berlin")).toBe(true);
    expect(isTimezone("UTC")).toBe(true);
    expect(isTimezone("Mars/Olympus")).toBe(false);
    expect(isTimezone("")).toBe(false);
  });
});

describe("main", () => {
  test("asks the name and the time zone, taking the defaults on blank answers, and sets up", async () => {
    const t = io(["", ""]);
    expect(await main([], t.fake)).toBe(0);
    expect(t.asked).toEqual(["Repo name (stats): ", "Time zone for counting days (America/Chicago): "]);
    expect(t.github.repos.get("octo-cat/stats")?.files.get("tallied.yml")).toContain("timezone: America/Chicago");
    expect(t.out()).toContain(
      "Done so far\nocto-cat/stats publishes your stats every day: https://octo-cat.github.io/stats/",
    );
    expect(t.out()).toContain(
      "Step 4: Create your GitHub App: https://github.com/stunnas/tallied/blob/main/template/README.md#step-4-create-your-github-app",
    );
    expect(t.out()).toContain("the daily run fails, and so does the freshness alarm");
  });

  test("asks again after a name or zone it can't use", async () => {
    const t = io(["my stats", "tallied", "Nowhere/Here", "Asia/Tokyo"]);
    expect(await main([], t.fake)).toBe(0);
    expect(t.asked).toHaveLength(4);
    expect(t.github.repos.has("octo-cat/tallied")).toBe(true);
    expect(t.github.repos.get("octo-cat/tallied")?.files.get("tallied.yml")).toContain("timezone: Asia/Tokyo");
  });

  test("asks nothing given on the command line, or with --yes, or with no terminal", async () => {
    for (const args of [["mine", "--timezone", "UTC"], ["--yes"], []]) {
      const t = io([undefined, undefined]);
      expect(await main(args, t.fake)).toBe(0);
      expect(t.asked.length).toBe(args.length === 0 ? 2 : 0);
    }
  });

  test("stops on a name or zone given on the command line that it can't use, without asking", async () => {
    const t = io();
    expect(await main(["my stats"], t.fake)).toBe(1);
    expect(await main(["--timezone", "Mars/Olympus", "-y"], t.fake)).toBe(1);
    expect(t.asked).toEqual([]);
    expect(t.github.writes).toEqual([]);
  });

  test("without gh, says how to get it and does nothing else", async () => {
    const t = io([], false);
    expect(await main([], t.fake)).toBe(1);
    expect(t.out()).toContain("https://cli.github.com");
    expect(t.asked).toEqual([]);
  });

  test("a setup problem worth retrying is printed with how to carry on, and exits 1", async () => {
    const t = io(["", ""]);
    t.github.fail = { match: /^POST .*\/pages$/, status: 500 };
    expect(await main([], t.fake)).toBe(1);
    expect(t.out()).toContain("GitHub didn't turn on Pages");
    expect(t.out()).toContain("once that's fixed, running this again carries on from there");
  });

  test("a refusal another run won't change says only what to do", async () => {
    const t = io(["", ""]);
    t.github.type = "Organization";
    expect(await main([], t.fake)).toBe(1);
    expect(t.out()).toContain("isn't a personal account");
    expect(t.out()).not.toContain("running this again");
  });

  test("an unexpected error isn't swallowed: the entry point reports it", async () => {
    const t = io(["", ""]);
    const fake = { ...t.fake, api: async () => Promise.reject(new TypeError("boom")) };
    await expect(main([], fake)).rejects.toThrow("boom");
  });

  test("with the run App made too, the last lines carry on from the first run", async () => {
    const t = io(["", "", "", ""]);
    const fake: Io = {
      ...t.fake,
      runApp: {
        terminal: true,
        key: async () => "check",
        status: loggedStatus([]),
        open: async () => {},
        ...fakeLogo().io,
        page: {
          async start(_state, manifest) {
            manifest("http://127.0.0.1:1/callback");
            return { url: "http://127.0.0.1:1/", code: Promise.resolve("the-code"), close: () => {} };
          },
        },
        setSecret: async () => true,
        appApi: async () => ({ status: 200, headers: new Map(), body: [{ account: { login: "octo-cat" } }] }),
        now: () => new Date(),
        wait: async () => {},
      },
    };
    expect(await main([], fake)).toBe(0);
    expect(t.out()).toContain("Created the run App octo-cat-tallied.");
    expect(t.out()).toContain("Still by hand for now: the first run and its approval, then the cards on your profile.");
    expect(t.out()).toContain(
      "Step 7: Run it and approve: https://github.com/stunnas/tallied/blob/main/template/README.md#step-7-run-it-and-approve",
    );
  });

  /** The run App's outside pieces, standing in: the page hands back a code at once. */
  const runAppPieces = (
    installedOn: string[],
    { terminal = true, key = "check" as "check" | "skip" } = {},
  ): NonNullable<Io["runApp"]> => ({
    terminal,
    key: async () => key,
    status: loggedStatus([]),
    open: async () => {},
    ...fakeLogo().io,
    page: {
      async start(_state, manifest) {
        manifest("http://127.0.0.1:1/callback");
        return { url: "http://127.0.0.1:1/", code: Promise.resolve("the-code"), close: () => {} };
      },
    },
    setSecret: async () => true,
    appApi: async () => ({
      status: 200,
      headers: new Map(),
      body: installedOn.map((login) => ({ account: { login } })),
    }),
    now: () => new Date(),
    wait: async () => {},
  });

  test("with no terminal, the run App is left and the last lines carry on from making it", async () => {
    const t = io([undefined, undefined, undefined]);
    expect(await main(["--yes"], { ...t.fake, runApp: runAppPieces(["octo-cat"], { terminal: false }) })).toBe(0);
    expect(t.out()).toContain("Making the run App needs a terminal to follow its install in, so it was left for now.");
    expect(t.out()).toContain("Still by hand for now: the run App, its key, the first run and its approval");
    expect(t.out()).toContain("#step-4-create-your-github-app");
  });

  test("an App stored but not confirmed installed carries on from installing it", async () => {
    const t = io(["", "", ""]);
    expect(await main([], { ...t.fake, runApp: runAppPieces([], { key: "skip" }) })).toBe(0);
    expect(t.out()).toContain("Still by hand for now: installing the run App if you haven't, then the first run");
    expect(t.out()).toContain(
      "Step 6: Install the App: https://github.com/stunnas/tallied/blob/main/template/README.md#step-6-install-the-app",
    );
  });

  test("a run App problem is printed like any setup problem", async () => {
    const t = io(["", "", ""]);
    const pieces = { ...runAppPieces([]), setSecret: async () => false };
    expect(await main([], { ...t.fake, runApp: pieces })).toBe(1);
    expect(t.out()).toContain("gh couldn't store the run App's key");
    expect(t.out()).toContain("once that's fixed, running this again carries on from there");
  });
});

describe("main with sign-in", () => {
  /** Sign-in's outside pieces, none of which these tests reach: the step ends before Cloudflare. */
  const signInPieces: NonNullable<Io["signIn"]> = {
    key: async () => "check",
    status: loggedStatus([]),
    open: async () => {},
    ...fakeLogo().io,
    page: { start: () => Promise.reject(new Error("not reached")) },
    cloudflare: {
      accounts: () => Promise.reject(new Error("not reached")),
      login: () => Promise.reject(new Error("not reached")),
      deploy: () => Promise.reject(new Error("not reached")),
      deployInTerminal: () => Promise.reject(new Error("not reached")),
      putSecret: () => Promise.reject(new Error("not reached")),
      close: async () => {},
    },
    appApi: () => Promise.reject(new Error("not reached")),
    fetchWorker: () => Promise.reject(new Error("not reached")),
    nodeVersion: "v22.21.1",
    now: () => new Date(),
    wait: async () => {},
  };

  test("declined: the last lines say Settings stays read-only until a rerun", async () => {
    const t = io(["", "", "n"]);
    expect(await main([], { ...t.fake, signIn: signInPieces })).toBe(0);
    expect(t.out()).toContain("Sign-in left out: Settings stays read-only.");
    expect(t.out()).toContain("Sign-in isn't set up, so Settings stays read-only: running this again offers it.");
  });

  test("already set: the last lines say Settings offers it once a run has published", async () => {
    const t = io(["", ""]);
    t.github.addRepo("stats", { variables: new Map([["TALLIED_SIGN_IN_URL", "https://w.x.workers.dev"]]) });
    expect(await main([], { ...t.fake, signIn: signInPieces })).toBe(0);
    expect(t.out()).toContain("Sign-in is already set up");
    expect(t.out()).toContain("Your dashboard's Settings offers Sign in once a run has published it.");
  });

  test("left out of the run (no pieces): only its step heading and a left-for-later note", async () => {
    const t = io(["", ""]);
    expect(await main([], t.fake)).toBe(0);
    expect(t.out()).toContain("[3/4] Sign-in\nLeft for later.\n");
    expect(t.out()).not.toContain("Settings");
    expect(t.out()).not.toContain("Sign in");
  });

  test("the four steps' headings, in order, each part left for by hand noted under its own", async () => {
    const t = io(["", ""]);
    expect(await main([], t.fake)).toBe(0);
    const out = t.out();
    const at = ["[1/4] Your repo", "[2/4] The run App", "[3/4] Sign-in", "[4/4] The first run"].map((h) =>
      out.indexOf(`${h}\n`),
    );
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const left = "Left for by hand: see the setup guide at the end.";
    expect(out).toContain(`[2/4] The run App\n${left}\n`);
    expect(out).toContain(`[4/4] The first run\n${left}\n`);
    expect(out).toContain("Done so far\n");
  });
});

describe("main with the first run", () => {
  test("published: the last lines carry on from the cards, with no warning about failing runs", async () => {
    const t = io(["", "", "", ""]);
    const pieces: NonNullable<Io["runApp"]> = {
      terminal: true,
      key: async () => "check",
      status: loggedStatus([]),
      open: async () => {},
      ...fakeLogo().io,
      page: {
        async start(_state: string, manifest: (redirectUrl: string) => Record<string, unknown>) {
          manifest("http://127.0.0.1:1/callback");
          return { url: "http://127.0.0.1:1/", code: Promise.resolve("the-code"), close: () => {} };
        },
      },
      setSecret: async () => true,
      appApi: async () => ({ status: 200, headers: new Map(), body: [{ account: { login: "octo-cat" } }] }),
      now: () => new Date(),
      wait: async () => {},
    };
    // The site already has the settings everything in the new tallied.yml needs: nothing waits, nothing is started.
    const fetchSite = async () => ({
      status: 200,
      text: publishedFor(t.github.repos.get("octo-cat/stats")?.files.get("tallied.yml") ?? ""),
    });
    expect(
      await main([], {
        ...t.fake,
        runApp: pieces,
        firstRun: { wait: async () => {}, status: loggedStatus([]), now: () => new Date(), fetchSite },
      }),
    ).toBe(0);
    expect(t.out()).toContain("Your site is published, with nothing waiting for approval.");
    expect(t.out()).toContain("Still by hand for now: the cards on your profile.");
    expect(t.out()).toContain("#step-8-put-the-cards-on-your-profile");
    expect(t.out()).not.toContain("the daily run fails");
    // Every part ran: the ending is Done, and no step says it was left for by hand.
    expect(t.out()).toContain("\nDone\n");
    expect(t.out()).not.toContain("Left for by hand");
  });

  test("not started when the run App was left: the first run is left too", async () => {
    const t = io([undefined, undefined, undefined]);
    const fetchSite = async () => {
      throw new Error("not reached");
    };
    expect(
      await main(["--yes"], {
        ...t.fake,
        firstRun: { wait: async () => {}, status: loggedStatus([]), now: () => new Date(), fetchSite },
      }),
    ).toBe(0);
    expect(t.out()).toContain("the first run and its approval");
  });
});

describe("browserCommand", () => {
  test("opens https and the page on 127.0.0.1, with the address as one argument, by platform", () => {
    const url = "https://github.com/apps/x/installations/new";
    expect(browserCommand(url, "darwin")).toEqual(["open", [url]]);
    expect(browserCommand(url, "win32")).toEqual(["rundll32", ["url.dll,FileProtocolHandler", url]]);
    expect(browserCommand(url, "linux")).toEqual(["xdg-open", [url]]);
    expect(browserCommand("http://127.0.0.1:5000/", "linux")).toEqual(["xdg-open", ["http://127.0.0.1:5000/"]]);
  });

  test("opens nothing else", () => {
    for (const url of [
      "http://example.com/",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "http://localhost:5000/",
      "-x",
    ])
      expect(browserCommand(url, "linux")).toBeUndefined();
  });
});

describe("staysOnSite", () => {
  const asked = "https://octo-cat.github.io/stats/tallied.json?run=1";

  test("an answer not redirected, or redirected within the site over HTTPS, is used", () => {
    expect(staysOnSite(asked, "")).toBe(true);
    expect(staysOnSite(asked, asked)).toBe(true);
    expect(staysOnSite(asked, "https://octo-cat.github.io/stats/other/tallied.json")).toBe(true);
  });

  test("one that ended on another host, or off HTTPS, isn't", () => {
    expect(staysOnSite(asked, "https://evil.example/tallied.json")).toBe(false);
    expect(staysOnSite(asked, "https://other.github.io/stats/tallied.json")).toBe(false);
    expect(staysOnSite(asked, "http://octo-cat.github.io/stats/tallied.json")).toBe(false);
    expect(staysOnSite("http://octo-cat.github.io/stats/tallied.json", "")).toBe(false);
  });
});
