import { describe, expect, test } from "bun:test";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { appJwt, INSTALL_POLL_TRIES } from "./app-manifest.ts";
import { SetupError } from "./errors.ts";
import { FakeGitHub, fakeLogo, loggedStatus, type Statuses, scriptedKey } from "./fake-github.ts";
import type { Answer } from "./github.ts";
import { CLIENT_ID_VARIABLE, KEY_ENVIRONMENT, KEY_SECRET, PERMISSIONS, type RunAppIo, runApp } from "./run-app.ts";

const REPO = "octo-cat/stats";
const INSTALL = "https://github.com/apps/octo-cat-tallied/installations/new";

interface Options {
  answers?: (string | undefined)[];
  code?: string | Error;
  installedOn?: string[];
  installAnswer?: (() => Promise<Answer>) | undefined;
  secretOk?: boolean;
  terminal?: boolean;
  /** Saving the logo fails. */
  logoFails?: boolean;
}

/** A GitHub with the repo and its key environment, and a run App step with every outside piece standing in. */
function setUp(options: Options = {}) {
  const github = new FakeGitHub();
  github.addRepo("stats");
  github.repos.get(REPO)?.envs.set(KEY_ENVIRONMENT, { custom: true, policies: [{ name: "main", type: "branch" }] });
  const lines: string[] = [];
  const statuses: Statuses = { running: 0 };
  const opened: string[] = [];
  const stored: { name: string; value: string }[] = [];
  const answers = [...(options.answers ?? ["", ""])];
  const pages: {
    state: string;
    manifest: Record<string, unknown>;
    closed: boolean;
    closedWith?: string | undefined;
  }[] = [];
  const appRequests: string[] = [];
  const logo = fakeLogo({ fails: options.logoFails ?? false });
  const io: RunAppIo = {
    ...logo.io,
    api: github.api,
    say: (line) => lines.push(line),
    terminal: options.terminal ?? true,
    key: scriptedKey(answers),
    status: loggedStatus(lines, statuses),
    open: async (url) => {
      opened.push(url);
    },
    page: {
      async start(state, manifest) {
        const page = {
          state,
          manifest: manifest("http://127.0.0.1:4321/callback"),
          closed: false,
          closedWith: undefined as string | undefined,
        };
        pages.push(page);
        const code = options.code ?? "the-code";
        return {
          url: "http://127.0.0.1:4321/",
          code: code instanceof Error ? Promise.reject(code) : Promise.resolve(code),
          close: (next?: string) => {
            page.closed = true;
            page.closedWith = next;
          },
        };
      },
    },
    setSecret: async (repo, environment, name, value) => {
      if (options.secretOk === false) return false;
      stored.push({ name, value });
      const target = github.repos.get(repo)?.envs.get(environment);
      if (target !== undefined) {
        target.secrets ??= new Set();
        target.secrets.add(name);
      }
      return true;
    },
    appApi: async (jwt, method, path): Promise<Answer> => {
      appRequests.push(`${method} ${path} ${jwt.split(".").length}`);
      if (options.installAnswer !== undefined) return options.installAnswer();
      const logins = options.installedOn ?? ["octo-cat"];
      return { status: 200, headers: new Map(), body: logins.map((login) => ({ account: { login } })) };
    },
    now: () => new Date("2026-12-14T12:00:00Z"),
    wait: async () => {},
  };
  const run = async () => {
    try {
      return { state: await runApp(io, "octo-cat", REPO), error: undefined };
    } catch (error) {
      return { state: undefined, error: error as SetupError };
    }
  };
  const env = () => github.repos.get(REPO)?.envs.get(KEY_ENVIRONMENT);
  return { github, lines, opened, stored, pages, appRequests, statuses, run, env, logo, out: () => lines.join("\n") };
}

describe("creating the run App", () => {
  test("from a manifest: read-only, only on this account, no webhook, back to the page on this computer", async () => {
    const t = setUp();
    await t.run();
    expect(t.pages[0]?.manifest).toEqual({
      name: "octo-cat-tallied",
      url: "https://github.com/octo-cat/stats",
      description: "Reads my activity, read-only, for my Tallied stats.",
      hook_attributes: { url: "https://github.com/octo-cat/stats", active: false },
      redirect_url: "http://127.0.0.1:4321/callback",
      public: false,
      default_permissions: PERMISSIONS,
      default_events: [],
    });
    expect(Object.values(PERMISSIONS)).toEqual(["read", "read", "read", "read"]);
    expect(t.pages[0]?.state).toMatch(/^[0-9a-f]{48}$/);
  });

  test("closes the page once the code is in, then stores the key, the client ID, and has it installed", async () => {
    const t = setUp();
    const { state, error } = await t.run();
    expect(error).toBeUndefined();
    expect(state).toBe("installed");
    // The browser that brought the code goes on to the install page in the same tab: nothing else is opened.
    expect(t.pages[0]?.closedWith).toBe(INSTALL);
    expect(t.statuses.running).toBe(0);
    expect(t.stored).toEqual([{ name: KEY_SECRET, value: t.github.madeApp.pem }]);
    expect(t.env()?.variables?.get(CLIENT_ID_VARIABLE)).toBe("Iv23liClientId");
    expect(t.opened).toEqual(["http://127.0.0.1:4321/"]);
    expect(t.appRequests).toEqual(["GET app/installations 3"]);
    expect(t.out()).toContain("The run App is installed on octo-cat.");
    // Its logo last, once it's installed: saved, shown, and where to upload it.
    expect(t.logo.saved.map((s) => s.name)).toEqual(["tallied-run-app-logo.png"]);
    expect(t.logo.revealed).toEqual(["/tmp/tallied-logo-test/tallied-run-app-logo.png"]);
    expect(t.lines.at(-1)).toContain(`Upload a logo: https://github.com/settings/apps/${t.github.madeApp.slug}`);
  });

  test("a logo that can't be saved is a note: the App is still made and installed", async () => {
    const t = setUp({ logoFails: true });
    expect(await t.run()).toEqual({ state: "installed", error: undefined });
    expect(t.out()).toContain("The run App's logo couldn't be saved (no space left on device)");
  });

  test("never prints the key or the App's other secrets", async () => {
    const t = setUp();
    await t.run();
    expect(t.out()).not.toContain("PRIVATE KEY");
    expect(t.out()).not.toContain(t.github.madeApp.pem.split("\n")[1] ?? "x");
    expect(t.out()).not.toContain("secret-not-to-keep");
  });

  test("is skipped once the client ID and key are both stored, without opening anything", async () => {
    const t = setUp();
    const env = t.env();
    if (env === undefined) throw new Error("no environment");
    env.variables = new Map([[CLIENT_ID_VARIABLE, "Iv1"]]);
    env.secrets = new Set([KEY_SECRET]);
    expect((await t.run()).state).toBe("stored");
    expect(t.pages).toEqual([]);
    expect(t.logo.saved).toEqual([]);
    expect(t.out()).toContain("already in tallied-sources");
  });

  test("with no terminal to follow its install in, it's left for now, before any page or browser", async () => {
    const t = setUp({ terminal: false });
    expect((await t.run()).state).toBe("skipped");
    expect(t.pages).toEqual([]);
    expect(t.opened).toEqual([]);
    expect(t.out()).toContain("needs a terminal to follow its install in");
  });
});

describe("a half-stored run App", () => {
  for (const [has, missing] of [
    [KEY_SECRET, CLIENT_ID_VARIABLE],
    [CLIENT_ID_VARIABLE, KEY_SECRET],
  ] as const)
    test(`with only ${has}, says to add ${missing} and install it, and opens nothing`, async () => {
      const t = setUp();
      const env = t.env();
      if (env === undefined) throw new Error("no environment");
      if (has === KEY_SECRET) env.secrets = new Set([KEY_SECRET]);
      else env.variables = new Map([[CLIENT_ID_VARIABLE, "Iv1"]]);
      const { error } = await t.run();
      expect(error).toBeInstanceOf(SetupError);
      expect(error?.message).toStartWith(`tallied-sources has ${has} but not ${missing}: add ${missing}`);
      expect(error?.message).toContain("Step 6: Install the App");
      expect(error?.retry).toBe(true);
      expect(t.pages).toEqual([]);
    });

  test("a lookup GitHub doesn't answer stops before anything", async () => {
    for (const [match, what] of [
      [/^GET .*\/secrets\/TALLIED_APP_KEY$/, "the TALLIED_APP_KEY secret"],
      [/^GET .*\/variables\/TALLIED_APP_CLIENT_ID$/, "the TALLIED_APP_CLIENT_ID variable"],
    ] as const) {
      const t = setUp();
      t.github.fail = { match, status: 500 };
      expect((await t.run()).error?.message).toBe(
        `GitHub didn't say whether tallied-sources has ${what} (500 Something went wrong).`,
      );
      expect(t.pages).toEqual([]);
    }
  });
});

describe("when creating it doesn't go through, nothing is stored", () => {
  const nothingStored = (t: ReturnType<typeof setUp>) => {
    expect(t.stored).toEqual([]);
    expect(t.env()?.variables?.has(CLIENT_ID_VARIABLE) ?? false).toBe(false);
  };

  test("a page that times out says to start over, and is closed", async () => {
    const t = setUp({ code: new Error("timed out") });
    const { error } = await t.run();
    expect(error?.message).toBe("The run App wasn't confirmed in the browser in time: run this again to start over.");
    expect(error?.retry).toBe(true);
    expect(t.pages[0]?.closed).toBe(true);
    nothingStored(t);
  });

  test("a page that stops for another reason says so, not that time ran out", async () => {
    const t = setUp({ code: new Error("listen EADDRINUSE") });
    expect((await t.run()).error?.message).toBe(
      "The page on this computer stopped before GitHub sent the code back: run this again to start over.",
    );
  });

  test("a code that isn't one GitHub gives never reaches a request path", async () => {
    const t = setUp({ code: "../user" });
    expect((await t.run()).error?.message).toBe("The code GitHub sent back wasn't one it gives.");
    expect(t.github.writes).toEqual([]);
  });

  test("a code GitHub won't convert", async () => {
    const t = setUp({ code: "other-code" });
    expect((await t.run()).error?.message).toBe("GitHub didn't create the run App (404 Not Found).");
    // The browser waiting on the page is sent back to the terminal, never to an install page.
    expect(t.pages[0]?.closed).toBe(true);
    expect(t.pages[0]?.closedWith).toBeUndefined();
    nothingStored(t);
  });

  for (const [field, value] of [
    ["client_id", undefined],
    ["pem", undefined],
    ["slug", "Not A Slug"],
    ["html_url", "https://example.com/apps/octo-cat-tallied"],
  ] as const)
    test(`an answer with ${field} ${value === undefined ? "missing" : "malformed"}`, async () => {
      const t = setUp();
      Object.assign(t.github.madeApp, { [field]: value });
      const { error } = await t.run();
      expect(error?.message).toStartWith(
        "GitHub's answer for the new run App was missing its details: nothing was stored.",
      );
      expect(error?.message).toContain("delete it from your GitHub Apps");
      expect(t.pages[0]?.closed).toBe(true);
      expect(t.pages[0]?.closedWith).toBeUndefined();
      nothingStored(t);
    });

  test("an App owned by someone else, or with no owner given", async () => {
    for (const owner of [{ login: "mallory", type: "User" }, undefined]) {
      const t = setUp();
      Object.assign(t.github.madeApp, { owner });
      const { error } = await t.run();
      expect(error?.message).toStartWith("The App GitHub sent back isn't owned by octo-cat: nothing was stored.");
      expect(error?.retry).toBe(false);
      nothingStored(t);
    }
  });

  test("an App with any other permissions than the four read-only ones", async () => {
    for (const permissions of [
      { ...PERMISSIONS, administration: "write" },
      { ...PERMISSIONS, contents: "write" },
      { contents: "read", issues: "read", metadata: "read" },
    ]) {
      const t = setUp();
      Object.assign(t.github.madeApp, { permissions });
      const { error } = await t.run();
      expect(error?.message).toStartWith("The App GitHub sent back doesn't have exactly the read-only permissions");
      expect(error?.message).toContain("(https://github.com/settings/apps/octo-cat-tallied/advanced)");
      nothingStored(t);
    }
  });
});

describe("when storing it doesn't go through", () => {
  test("a key gh couldn't store names everything to add by hand, the client ID included, and the install", async () => {
    const t = setUp({ secretOk: false });
    const { error } = await t.run();
    expect(error?.message).toContain("generate a private key");
    expect(error?.message).toContain("In the App's settings (https://github.com/settings/apps/octo-cat-tallied)");
    expect(error?.message).toContain(
      `add it as ${KEY_SECRET} and the client ID Iv23liClientId as ${CLIENT_ID_VARIABLE}`,
    );
    expect(error?.message).toContain(`then install it: ${INSTALL}`);
    expect(error?.message).toContain("Don't run this again until both are added, or it makes a second App.");
    expect(error?.retry).toBe(true);
    expect(t.env()?.variables?.has(CLIENT_ID_VARIABLE) ?? false).toBe(false);
  });

  test("a client ID GitHub didn't store names it (it isn't secret) and the install", async () => {
    const t = setUp();
    t.github.fail = { match: /^POST .*\/variables$/, status: 422 };
    const { error } = await t.run();
    expect(error?.message).toContain(`add ${CLIENT_ID_VARIABLE} = Iv23liClientId to tallied-sources by hand`);
    expect(error?.message).toContain(`then install it: ${INSTALL}`);
    expect(error?.retry).toBe(true);
  });
});

describe("installing it", () => {
  /** Install answers in turn, the last repeating: an account it's installed on, or none. */
  const installs = (...seq: string[][]) => {
    let i = 0;
    return async (): Promise<Answer> => {
      const logins = seq[Math.min(i++, seq.length - 1)] ?? [];
      return { status: 200, headers: new Map(), body: logins.map((login) => ({ account: { login } })) };
    };
  };

  test("carries on by itself as soon as it's installed, saying once that it isn't yet", async () => {
    const t = setUp({ answers: [], installAnswer: installs([], [], [], ["octo-cat"]) });
    expect((await t.run()).state).toBe("installed");
    expect(t.appRequests).toHaveLength(4);
    expect(t.out().split("It isn't installed on octo-cat yet.").length - 1).toBe(1);
    // The keys are a line of their own, before the status, so a narrow terminal can't cut them off.
    expect(t.out()).toContain("Press Enter to check now, or s to skip.\nWaiting for you to click Install on GitHub\n");
    expect(t.out()).toContain("It isn't installed on octo-cat yet.\nChecking again every few seconds\n");
  });

  test("the first check says nothing: it comes before anything could be installed", async () => {
    const t = setUp({ answers: [], installAnswer: installs([], ["octo-cat"]) });
    expect((await t.run()).state).toBe("installed");
    expect(t.out()).not.toContain("It isn't installed on octo-cat yet.");
  });

  test("never installed: checks until time runs out, then says where to install it", async () => {
    const t = setUp({ answers: [], installedOn: [] });
    expect((await t.run()).state).toBe("stored");
    expect(t.appRequests).toHaveLength(INSTALL_POLL_TRIES);
    expect(t.out()).toContain(`Install it before the first run, if you haven't: ${INSTALL}`);
  });

  test("skip moves on at once, saying where to install it", async () => {
    const t = setUp({ answers: ["skip"], installedOn: [] });
    expect((await t.run()).state).toBe("stored");
    expect(t.appRequests).toHaveLength(1);
    expect(t.out()).toContain(`Install it before the first run, if you haven't: ${INSTALL}`);
    // Installed or not, its logo is offered.
    expect(t.logo.saved.map((s) => s.name)).toEqual(["tallied-run-app-logo.png"]);
  });

  test("no terminal at the install wait leaves it after one check, saying where", async () => {
    const t = setUp({ answers: [undefined], installedOn: [] });
    expect((await t.run()).state).toBe("stored");
    expect(t.appRequests).toHaveLength(1);
    expect(t.out()).toContain(INSTALL);
  });

  test("an answer other than 200 is said once, and checked again", async () => {
    const t = setUp({
      answers: [],
      installAnswer: async () => ({ status: 401, headers: new Map(), body: { message: "Bad credentials" } }),
    });
    expect((await t.run()).state).toBe("stored");
    expect(t.out().split("GitHub didn't say where it's installed (401 Bad credentials).").length - 1).toBe(1);
  });

  test("a request that fails, or a key that can't sign, leaves the install unchecked, with the key already stored", async () => {
    for (const broken of ["request", "key"] as const) {
      const t = setUp(
        broken === "request" ? { installAnswer: () => Promise.reject(new TypeError("fetch failed")) } : {},
      );
      if (broken === "key") Object.assign(t.github.madeApp, { pem: "not a key" });
      const { state, error } = await t.run();
      expect(error).toBeUndefined();
      expect(state).toBe("stored");
      expect(t.stored).toHaveLength(1);
      expect(t.out()).toContain("Where it's installed couldn't be checked from here.");
      expect(t.out()).toContain(INSTALL);
    }
  });
});

describe("appJwt", () => {
  test("is an RS256 token the key signs, issued by the client ID, a minute back and nine ahead", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
    const jwt = appJwt("Iv1abc", pem, new Date("2026-12-14T12:00:00Z"));
    const [header = "", payload = "", signature = ""] = jwt.split(".");
    const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    const now = Date.parse("2026-12-14T12:00:00Z") / 1000;
    expect(decode(payload)).toEqual({ iat: now - 60, exp: now + 540, iss: "Iv1abc" });
    const signed = `${header}.${payload}`;
    expect(createVerify("RSA-SHA256").update(signed).verify(publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });
});
