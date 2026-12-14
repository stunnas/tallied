import { describe, expect, test } from "bun:test";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { SetupError } from "./errors.ts";
import { FakeGitHub } from "./fake-github.ts";
import type { Answer } from "./github.ts";
import {
  appJwt,
  CLIENT_ID_VARIABLE,
  KEY_ENVIRONMENT,
  KEY_SECRET,
  PERMISSIONS,
  type RunAppIo,
  runApp,
} from "./run-app.ts";

const REPO = "octo-cat/stats";

/** A GitHub with the repo and its key environment, and a run App step with every outside piece standing in. */
function setUp(
  options: { answers?: (string | undefined)[]; code?: string | Error; installedOn?: string[]; secretOk?: boolean } = {},
) {
  const github = new FakeGitHub();
  github.addRepo("stats");
  github.repos.get(REPO)?.envs.set(KEY_ENVIRONMENT, { custom: true, policies: [{ name: "main", type: "branch" }] });
  const lines: string[] = [];
  const opened: string[] = [];
  const stored: { repo: string; environment: string; name: string; value: string }[] = [];
  const answers = [...(options.answers ?? ["", ""])];
  const pages: { state: string; manifest: Record<string, unknown>; closed: boolean }[] = [];
  const appRequests: string[] = [];
  const io: RunAppIo = {
    api: github.api,
    say: (line) => lines.push(line),
    ask: async () => answers.shift(),
    open: async (url) => {
      opened.push(url);
    },
    page: {
      async start(state, manifest) {
        const page = { state, manifest: manifest("http://127.0.0.1:4321/callback"), closed: false };
        pages.push(page);
        const code = options.code ?? "the-code";
        return {
          url: "http://127.0.0.1:4321/",
          code: code instanceof Error ? Promise.reject(code) : Promise.resolve(code),
          close: () => {
            page.closed = true;
          },
        };
      },
    },
    setSecret: async (repo, environment, name, value) => {
      if (options.secretOk === false) return false;
      stored.push({ repo, environment, name, value });
      const target = github.repos.get(repo)?.envs.get(environment);
      if (target !== undefined) {
        target.secrets ??= new Set();
        target.secrets.add(name);
      }
      return true;
    },
    appApi: async (jwt, path): Promise<Answer> => {
      appRequests.push(`${path} ${jwt.split(".").length}`);
      return {
        status: 200,
        headers: new Map(),
        body: (options.installedOn ?? ["octo-cat"]).map((login) => ({ account: { login } })),
      };
    },
    now: () => new Date("2026-12-14T12:00:00Z"),
  };
  const run = async () => {
    try {
      return { done: await runApp(io, "octo-cat", REPO), error: undefined };
    } catch (error) {
      return { done: undefined, error };
    }
  };
  return { github, io, lines, opened, stored, pages, appRequests, run, out: () => lines.join("\n") };
}

const env = (t: ReturnType<typeof setUp>) => t.github.repos.get(REPO)?.envs.get(KEY_ENVIRONMENT);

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

  test("stores the key, then the client ID, in tallied-sources, has it installed, and closes the page", async () => {
    const t = setUp();
    const { done, error } = await t.run();
    expect(error).toBeUndefined();
    expect(done).toEqual({ created: true, page: "https://github.com/apps/octo-cat-tallied" });
    expect(t.stored).toEqual([
      { repo: REPO, environment: KEY_ENVIRONMENT, name: KEY_SECRET, value: t.github.madeApp.pem },
    ]);
    expect(env(t)?.variables?.get(CLIENT_ID_VARIABLE)).toBe("Iv23liClientId");
    expect(t.opened).toEqual(["http://127.0.0.1:4321/", "https://github.com/apps/octo-cat-tallied/installations/new"]);
    expect(t.appRequests).toEqual(["app/installations 3"]);
    expect(t.out()).toContain("The run App is installed on octo-cat.");
    expect(t.pages[0]?.closed).toBe(true);
  });

  test("never prints the key or the App's other secrets", async () => {
    const t = setUp();
    await t.run();
    expect(t.out()).not.toContain("PRIVATE KEY");
    expect(t.out()).not.toContain(t.github.madeApp.pem.split("\n")[1] ?? "x");
    expect(t.out()).not.toContain("secret-not-to-keep");
  });

  test("a key that can't sign still stores, and says the install can't be checked", async () => {
    const t = setUp();
    Object.assign(t.github.madeApp, { pem: "not a key" });
    const { error } = await t.run();
    expect(error).toBeUndefined();
    expect(t.out()).toContain("couldn't sign a request");
    expect(t.out()).toContain("Install it before the first run");
  });

  test("is skipped once the client ID and key are both stored, without opening anything", async () => {
    const t = setUp();
    const environment = env(t);
    if (environment === undefined) throw new Error("no environment");
    environment.variables = new Map([[CLIENT_ID_VARIABLE, "Iv1"]]);
    environment.secrets = new Set([KEY_SECRET]);
    const { done } = await t.run();
    expect(done).toEqual({ created: false });
    expect(t.pages).toEqual([]);
    expect(t.out()).toContain("already in tallied-sources");
  });

  test("refuses a half-stored App, saying which half is missing", async () => {
    const t = setUp();
    const environment = env(t);
    if (environment === undefined) throw new Error("no environment");
    environment.secrets = new Set([KEY_SECRET]);
    const { error } = await t.run();
    expect(error).toBeInstanceOf(SetupError);
    expect((error as SetupError).message).toStartWith(
      "tallied-sources has TALLIED_APP_KEY but not TALLIED_APP_CLIENT_ID.",
    );
    expect((error as SetupError).retry).toBe(false);
    expect(t.pages).toEqual([]);
  });
});

describe("when creating it doesn't go through", () => {
  test("with no terminal to confirm in, it stops before the browser, and closes the page", async () => {
    const t = setUp({ answers: [undefined] });
    const { error } = await t.run();
    expect((error as Error).message).toBe("Creating the run App needs your browser: run this again in a terminal.");
    expect(t.opened).toEqual([]);
    expect(t.pages[0]?.closed).toBe(true);
  });

  test("a page that times out says to start over", async () => {
    const t = setUp({ code: new Error("timed out") });
    const { error } = await t.run();
    expect((error as Error).message).toBe(
      "The run App wasn't confirmed in the browser in time: run this again to start over.",
    );
  });

  test("a code GitHub won't convert stores nothing", async () => {
    const t = setUp({ code: "other-code" });
    const { error } = await t.run();
    expect((error as Error).message).toBe("GitHub didn't create the run App (404 Not Found).");
    expect(t.stored).toEqual([]);
  });

  test("a key gh couldn't store says how to make a new one, and stores no client ID", async () => {
    const t = setUp({ secretOk: false });
    const { error } = await t.run();
    expect((error as SetupError).message).toContain(
      "generate a private key and add it to tallied-sources as TALLIED_APP_KEY",
    );
    expect((error as SetupError).message).toContain("https://github.com/apps/octo-cat-tallied");
    expect(env(t)?.variables?.has(CLIENT_ID_VARIABLE) ?? false).toBe(false);
  });

  test("a client ID GitHub didn't store names it, to add by hand (it isn't secret)", async () => {
    const t = setUp();
    t.github.fail = { match: /^POST .*\/variables$/, status: 422 };
    const { error } = await t.run();
    expect((error as Error).message).toContain(`add ${CLIENT_ID_VARIABLE} = Iv23liClientId to tallied-sources by hand`);
  });

  test("an install not found is asked about again; skipping says where to install it", async () => {
    const t = setUp({ answers: ["", "", "skip"], installedOn: ["someone-else"] });
    const { error } = await t.run();
    expect(error).toBeUndefined();
    expect(t.out()).toContain("It isn't installed on octo-cat yet.");
    expect(t.out()).toContain(
      "Install it before the first run: https://github.com/apps/octo-cat-tallied/installations/new",
    );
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
    const verified = createVerify("RSA-SHA256")
      .update(`${header}.${payload}`)
      .verify(publicKey, Buffer.from(signature, "base64url"));
    expect(verified).toBe(true);
  });
});
