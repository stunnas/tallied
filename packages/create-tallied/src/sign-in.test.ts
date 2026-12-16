import { describe, expect, test } from "bun:test";
import { handle } from "../../worker/src/worker.ts";
import { INSTALL_POLL_TRIES } from "./app-manifest.ts";
import type { SetupError } from "./errors.ts";
import { FakeGitHub, fakeLogo, loggedStatus, type Statuses, scriptedAsk, scriptedKey } from "./fake-github.ts";
import type { Answer } from "./github.ts";
import { SIGN_IN_PERMISSIONS, SIGN_IN_VARIABLE, type SignInIo, signIn, signInManifestFor } from "./sign-in.ts";
import type { Account, Deployed } from "./wrangler.ts";

const REPO = "octo-cat/stats";
const SITE = "https://octo-cat.github.io/stats/";
const WORKER = "https://tallied-sign-in-stats.octo-cat.workers.dev";
const ACCOUNT = { id: "0123456789abcdef0123456789abcdef", name: "Octo" };
const INSTALL = "https://github.com/apps/octo-cat-tallied-sign-in/installations/new";

interface Options {
  answers?: (string | undefined)[];
  /** Each whoami answer in turn: the accounts, undefined for signed out, or a problem. */
  accounts?: (readonly Account[] | undefined | string)[];
  /** Answers some App API requests instead of the installed-on-the-repo default. */
  appAnswer?: (method: string, path: string) => Promise<Answer> | undefined;
  loginOk?: boolean;
  /** Saving the logo fails. */
  logoFails?: boolean;
  deploys?: Deployed[];
  /** Whether the deploy with the terminal (to register a workers.dev subdomain) goes through. */
  terminalOk?: boolean;
  secretOk?: boolean;
  /** What the Worker's /login answers with, by try. */
  worker?: ({ status: number; location: string | null } | Error)[];
  installation?: { selection: string; repos: string[] } | undefined;
  nodeVersion?: string;
}

/** The sign-in step with every outside piece standing in: GitHub in memory, Cloudflare, the Worker and the App's API. */
function setUp(options: Options = {}) {
  const github = new FakeGitHub();
  github.addRepo("stats");
  Object.assign(github.madeApp, {
    slug: "octo-cat-tallied-sign-in",
    html_url: "https://github.com/apps/octo-cat-tallied-sign-in",
    client_id: "Iv23liSignIn",
    client_secret: "client-secret-value-1234567890",
    permissions: { ...SIGN_IN_PERMISSIONS },
  });
  const lines: string[] = [];
  const statuses: Statuses = { running: 0 };
  const opened: string[] = [];
  const answers = [...(options.answers ?? ["", "", ""])];
  const accounts = [...(options.accounts ?? [[ACCOUNT]])];
  const deploys = [...(options.deploys ?? [{ url: WORKER }, { url: WORKER }])];
  const worker = [
    ...(options.worker ?? [
      { status: 303, location: "https://github.com/login/oauth/authorize?client_id=Iv23liSignIn&state=x" },
    ]),
  ];
  const pages: { manifest: Record<string, unknown>; closed: boolean; closedWith?: string | undefined }[] = [];
  const cf = {
    closed: 0,
    inTerminal: [] as { account: string; name: string; vars: Record<string, string> }[],
    logins: 0,
    deployed: [] as { account: string; name: string; vars: Record<string, string> }[],
    secrets: [] as { name: string; secret: string; value: string }[],
  };
  const appRequests: string[] = [];
  const workerRequests: string[] = [];
  const logo = fakeLogo({ fails: options.logoFails ?? false });
  const installation = "installation" in options ? options.installation : { selection: "selected", repos: [REPO] };
  const io: SignInIo = {
    ...logo.io,
    api: github.api,
    say: (line) => lines.push(line),
    ask: scriptedAsk(answers),
    key: scriptedKey(answers),
    status: loggedStatus(lines, statuses),
    open: async (url) => {
      opened.push(url);
    },
    page: {
      async start(_state, manifest) {
        const page = {
          manifest: manifest("http://127.0.0.1:4321/callback"),
          closed: false,
          closedWith: undefined as string | undefined,
        };
        pages.push(page);
        return {
          url: "http://127.0.0.1:4321/",
          code: Promise.resolve("the-code"),
          close: (next?: string) => {
            page.closed = true;
            page.closedWith = next;
          },
        };
      },
    },
    cloudflare: {
      accounts: async () => {
        const answer = accounts.length > 1 ? accounts.shift() : accounts[0];
        if (answer === undefined) return { signedOut: true };
        return typeof answer === "string" ? { problem: answer } : { accounts: answer };
      },
      login: async () => {
        cf.logins++;
        return options.loginOk !== false;
      },
      deploy: async (account, name, vars) => {
        cf.deployed.push({ account, name, vars: { ...vars } });
        return deploys.shift() ?? { problem: "no more deploys" };
      },
      close: async () => {
        cf.closed++;
      },
      deployInTerminal: async (account, name, vars) => {
        cf.inTerminal.push({ account, name, vars: { ...vars } });
        return options.terminalOk !== false;
      },
      putSecret: async (_account, name, secret, value) => {
        if (options.secretOk === false) return false;
        cf.secrets.push({ name, secret, value });
        return true;
      },
    },
    appApi: async (token, method, path, body): Promise<Answer> => {
      appRequests.push(
        `${method} ${path}${body === undefined ? "" : ` ${JSON.stringify(body)}`} ${token.split(".").length}`,
      );
      const given = options.appAnswer?.(method, path);
      if (given !== undefined) return given;
      const ok = (status: number, json?: unknown): Answer => ({ status, headers: new Map(), body: json });
      if (path === "app/installations")
        return ok(
          200,
          installation === undefined
            ? []
            : [{ id: 7, account: { login: "octo-cat" }, repository_selection: installation.selection }],
        );
      if (path === "app/installations/7/access_tokens") return ok(201, { token: "ghs_listing" });
      if (path.startsWith("installation/repositories"))
        return ok(200, { repositories: (installation?.repos ?? []).map((full_name) => ({ full_name })) });
      if (path === "installation/token") return ok(204);
      return ok(404, { message: "Not Found" });
    },
    fetchWorker: async (url) => {
      workerRequests.push(url);
      const reply = worker.length > 1 ? worker.shift() : worker[0];
      if (reply instanceof Error || reply === undefined) throw reply ?? new Error("no reply");
      return reply;
    },
    nodeVersion: options.nodeVersion ?? "v22.21.1",
    now: () => new Date("2026-12-14T12:00:00Z"),
    wait: async () => {},
  };
  const run = async () => {
    try {
      return { state: await signIn(io, "octo-cat", REPO, SITE), error: undefined };
    } catch (error) {
      return { state: undefined, error: error as SetupError };
    }
  };
  const variable = () => github.repos.get(REPO)?.variables?.get(SIGN_IN_VARIABLE);
  return {
    github,
    lines,
    opened,
    pages,
    cf,
    logo,
    appRequests,
    workerRequests,
    statuses,
    run,
    variable,
    out: () => lines.join("\n"),
  };
}

describe("setting up sign-in", () => {
  test("deploys the Worker, makes the App with its callback, gives the Worker the App, and sets the variable", async () => {
    const t = setUp();
    const { state, error } = await t.run();
    expect(error).toBeUndefined();
    expect(state).toBe("installed");
    const vars = { OWNER_ID: "583231", DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/" };
    expect(t.cf.deployed).toEqual([
      { account: ACCOUNT.id, name: "tallied-sign-in-stats", vars },
      { account: ACCOUNT.id, name: "tallied-sign-in-stats", vars: { ...vars, CLIENT_ID: "Iv23liSignIn" } },
    ]);
    expect(t.pages[0]?.manifest).toEqual(
      signInManifestFor("octo-cat", "https://github.com/octo-cat/stats", WORKER, "http://127.0.0.1:4321/callback"),
    );
    // The browser that brought the code goes on to the install page in the same tab: nothing else is opened.
    expect(t.pages[0]?.closedWith).toBe(INSTALL);
    expect(t.cf.secrets.map((s) => s.secret)).toEqual(["CLIENT_SECRET", "STATE_KEY"]);
    expect(t.cf.secrets[0]?.value).toBe("client-secret-value-1234567890");
    expect(t.cf.secrets[1]?.value).toMatch(/^[0-9a-f]{64}$/);
    expect(t.variable()).toBe(WORKER);
    expect(t.opened).toEqual(["http://127.0.0.1:4321/"]);
    expect(t.out()).toContain("The sign-in App is installed on octo-cat/stats alone.");
    expect(t.out()).toContain("Deploying the sign-in Worker tallied-sign-in-stats to Cloudflare");
    expect(t.out()).toContain("Checking the Worker sends sign-ins on to GitHub");
    // Its logo, with the key badge, last.
    expect(t.logo.saved.map((s) => s.name)).toEqual(["tallied-sign-in-app-logo.png"]);
    expect(t.logo.revealed).toEqual(["/tmp/tallied-logo-test/tallied-sign-in-app-logo.png"]);
    expect(t.lines.at(-1)).toContain("Upload a logo: https://github.com/settings/apps/");
  });

  test("the manifest: private, no webhook, never Workflows, Administration, Secrets or Environments", () => {
    const manifest = signInManifestFor(
      "octo-cat",
      "https://github.com/octo-cat/stats",
      WORKER,
      "http://127.0.0.1:1/callback",
    );
    expect(manifest).toMatchObject({
      name: "octo-cat-tallied-sign-in",
      public: false,
      hook_attributes: { url: "https://github.com/octo-cat/stats", active: false },
      callback_urls: [`${WORKER}/callback`],
      request_oauth_on_install: false,
      default_events: [],
    });
    expect(Object.keys(SIGN_IN_PERMISSIONS).sort()).toEqual(["actions", "contents", "metadata", "pull_requests"]);
  });

  test("checks the Worker sends sign-ins to GitHub with the App's client ID, retrying while it isn't up", async () => {
    const t = setUp({
      worker: [
        new Error("fetch failed"),
        { status: 500, location: null },
        { status: 303, location: "https://github.com/login/oauth/authorize?client_id=Iv23liSignIn" },
      ],
    });
    expect((await t.run()).state).toBe("installed");
    expect(t.workerRequests).toHaveLength(3);
    expect(t.workerRequests[0]).toMatch(new RegExp(`^${WORKER}/login\\?nonce=[\\w-]{43}$`));
  });

  test("takes the real Worker's answer, and any redirect status", async () => {
    const env = {
      CLIENT_ID: "Iv23liSignIn",
      CLIENT_SECRET: "client-secret-value-1234567890",
      OWNER_ID: "583231",
      DASHBOARD_URL: "https://octo-cat.github.io/stats/dashboard/",
      STATE_KEY: "ab".repeat(32),
    };
    const real = async (url: string) => {
      const reply = await handle(new Request(url), env, () => Promise.reject(new Error("no GitHub here")));
      return { status: reply.status, location: reply.headers.get("location") };
    };
    const worker = await real(`${WORKER}/login?nonce=${"n".repeat(43)}`);
    expect(worker.location).toStartWith("https://github.com/login/oauth/authorize?");
    for (const status of [worker.status, 301, 302, 307, 308]) {
      const each = setUp({ worker: [{ status, location: worker.location }] });
      expect((await each.run()).state).toBe("installed");
    }
  });

  test("never prints the client secret, the Worker's key or the App's private key", async () => {
    const t = setUp();
    await t.run();
    expect(t.out()).not.toContain("client-secret-value");
    expect(t.out()).not.toContain(t.cf.secrets[1]?.value ?? "x");
    expect(t.out()).not.toContain("PRIVATE KEY");
  });

  test("lists the repos with a metadata-only token, then revokes it", async () => {
    const t = setUp();
    await t.run();
    expect(t.appRequests).toEqual([
      "GET app/installations 3",
      'POST app/installations/7/access_tokens {"permissions":{"metadata":"read"}} 3',
      "GET installation/repositories?per_page=100 1",
      "DELETE installation/token 1",
    ]);
  });
});

describe("before anything is made", () => {
  test("already set: says so and changes nothing", async () => {
    const t = setUp();
    t.github.addRepo("stats", { variables: new Map([[SIGN_IN_VARIABLE, WORKER]]) });
    expect((await t.run()).state).toBe("set");
    expect(t.out()).toContain(`Sign-in is already set up: ${SIGN_IN_VARIABLE} is ${WORKER}`);
    expect(t.cf.deployed).toEqual([]);
    expect(t.pages).toEqual([]);
    expect(t.logo.saved).toEqual([]);
  });

  test("a lookup GitHub doesn't answer stops it", async () => {
    const t = setUp();
    t.github.fail = { match: /^GET .*\/actions\/variables\//, status: 500 };
    expect((await t.run()).error?.message).toBe(
      `GitHub didn't say whether ${SIGN_IN_VARIABLE} is set (500 Something went wrong).`,
    );
  });

  test("declined, or no terminal: nothing is made", async () => {
    for (const [answer, state] of [
      ["n", "declined"],
      ["No", "declined"],
      [undefined, "skipped"],
    ] as const) {
      const t = setUp({ answers: [answer] });
      expect((await t.run()).state).toBe(state);
      expect(t.cf.deployed).toEqual([]);
      expect(t.cf.logins).toBe(0);
    }
  });

  test("a Node wrangler can't run on stops before Cloudflare", async () => {
    const t = setUp({ nodeVersion: "v22.11.0" });
    const { error } = await t.run();
    expect(error?.message).toContain("this is Node 22.11.0");
    expect(error?.retry).toBe(true);
    expect(t.cf.deployed).toEqual([]);
  });

  test("signs wrangler in when it isn't, then carries on", async () => {
    const t = setUp({ accounts: [undefined, [ACCOUNT]] });
    expect((await t.run()).state).toBe("installed");
    expect(t.cf.logins).toBe(1);
    expect(t.out()).toContain("Sign in to Cloudflare in your browser");
  });

  test("a login that doesn't finish, or still isn't signed in, stops it", async () => {
    const failed = setUp({ accounts: [undefined], loginOk: false });
    expect((await failed.run()).error?.message).toContain("Signing in to Cloudflare didn't finish");
    const still = setUp({ accounts: [undefined, undefined] });
    expect((await still.run()).error?.message).toContain("still isn't signed in");
    expect(still.cf.deployed).toEqual([]);
  });

  test("several accounts: asks which, again after an answer that isn't one", async () => {
    const other = { id: "fedcba9876543210fedcba9876543210", name: "Work" };
    const t = setUp({ accounts: [[ACCOUNT, other]], answers: ["", "3", "2", "", ""] });
    expect((await t.run()).state).toBe("installed");
    expect(t.out()).toContain("Type a number from 1 to 2.");
    expect(t.cf.deployed[0]?.account).toBe(other.id);
  });

  test("no account at all stops it", async () => {
    const t = setUp({ accounts: [[]] });
    expect((await t.run()).error?.message).toBe("Your Cloudflare login has no account to deploy to.");
  });

  test("a first deploy that fails says wrangler's problem, before any App", async () => {
    const t = setUp({
      deploys: [{ problem: "wrangler couldn't deploy the Worker (exit 1):\nno workers.dev subdomain" }],
    });
    expect((await t.run()).error?.message).toContain("no workers.dev subdomain");
    expect(t.pages).toEqual([]);
  });
});

describe("after the App is made, a stop says to delete it first", () => {
  const deleteIt =
    "Delete the App in its settings (https://github.com/settings/apps/octo-cat-tallied-sign-in/advanced), then run this again.";

  test("a secret wrangler couldn't store", async () => {
    const t = setUp({ secretOk: false });
    const { error } = await t.run();
    expect(error?.message).toBe(`wrangler couldn't give the Worker its CLIENT_SECRET. ${deleteIt}`);
    expect(t.variable()).toBeUndefined();
  });

  test("a second deploy that fails, or lands elsewhere", async () => {
    const failed = setUp({
      deploys: [{ url: WORKER }, { problem: "wrangler couldn't deploy the Worker (exit 1):\nx" }],
    });
    expect((await failed.run()).error?.message).toContain(deleteIt);
    const moved = setUp({ deploys: [{ url: WORKER }, { url: "https://tallied-sign-in-stats.other.workers.dev" }] });
    expect((await moved.run()).error?.message).toContain("between deploys");
    expect(moved.variable()).toBeUndefined();
  });

  test("a Worker that never sends sign-ins on with this client ID", async () => {
    for (const reply of [
      { status: 303, location: "https://github.com/login/oauth/authorize?client_id=someone-else" },
      { status: 303, location: "https://evil.example/login/oauth/authorize?client_id=Iv23liSignIn" },
      { status: 200, location: "https://github.com/login/oauth/authorize?client_id=Iv23liSignIn" },
      { status: 500, location: null },
    ]) {
      const t = setUp({ worker: [reply] });
      expect((await t.run()).error?.message).toContain(deleteIt);
      expect(t.workerRequests).toHaveLength(6);
      expect(t.variable()).toBeUndefined();
      // The deploys' and the check's status lines are stopped though the step threw.
      expect(t.statuses.running).toBe(0);
    }
  });

  test("an App with other permissions is refused before the Worker gets anything", async () => {
    const t = setUp();
    Object.assign(t.github.madeApp, { permissions: { ...SIGN_IN_PERMISSIONS, workflows: "write" } });
    const { error } = await t.run();
    expect(error?.message).toStartWith("The App GitHub sent back doesn't have exactly the permissions asked for");
    expect(error?.retry).toBe(false);
    expect(t.cf.secrets).toEqual([]);
    expect(t.pages[0]?.closed).toBe(true);
    expect(t.pages[0]?.closedWith).toBeUndefined();
  });

  test("a variable GitHub didn't store names it, and the install", async () => {
    const t = setUp();
    t.github.fail = { match: /^POST .*\/actions\/variables$/, status: 422 };
    const { error } = await t.run();
    expect(error?.message).toContain(`add the repository variable ${SIGN_IN_VARIABLE} = ${WORKER} by hand`);
    expect(error?.message).toContain(INSTALL);
  });
});

describe("installing it on the repo alone", () => {
  test("on all repos: says to change it, and keeps checking", async () => {
    const t = setUp({ installation: { selection: "all", repos: [REPO] }, answers: [""] });
    expect((await t.run()).state).toBe("set");
    expect(t.out()).toContain("It's installed on all your repos. Change it to only octo-cat/stats in its settings: ");
    expect(t.out()).toContain(`Install it on octo-cat/stats alone before signing in, if you haven't: ${INSTALL}`);
  });

  test("on other repos too: names them", async () => {
    const t = setUp({
      installation: { selection: "selected", repos: [REPO, "octo-cat/secret"] },
      answers: [""],
    });
    expect((await t.run()).state).toBe("set");
    expect(t.out()).toContain("It's installed on other repos too (octo-cat/secret)");
  });

  test("not on this repo, or not installed at all", async () => {
    const elsewhere = setUp({
      installation: { selection: "selected", repos: ["octo-cat/other"] },
      answers: [""],
    });
    await elsewhere.run();
    expect(elsewhere.out()).toContain("It's installed on octo-cat/other, not octo-cat/stats. Change it to only");
    const empty = setUp({ installation: { selection: "selected", repos: [] }, answers: [""] });
    await empty.run();
    expect(empty.out()).toContain("It isn't installed on octo-cat/stats yet. Add it in its settings: ");
    const none = setUp({ installation: undefined, answers: [""] });
    expect((await none.run()).state).toBe("set");
    expect(none.out()).toContain("It isn't installed on octo-cat yet.");
  });

  test("the variable is set even when the install isn't confirmed", async () => {
    const t = setUp({ answers: ["", "skip"], installation: undefined });
    expect((await t.run()).state).toBe("set");
    expect(t.variable()).toBe(WORKER);
    // Installed or not, its logo is offered.
    expect(t.logo.saved.map((s) => s.name)).toEqual(["tallied-sign-in-app-logo.png"]);
  });

  test("a logo that can't be saved is a note: sign-in is still set up and installed", async () => {
    const t = setUp({ logoFails: true });
    expect(await t.run()).toEqual({ state: "installed", error: undefined });
    expect(t.out()).toContain("The sign-in App's logo couldn't be saved (no space left on device)");
  });
});

describe("more ways it stops", () => {
  test("GitHub not saying the account's ID stops it before any deploy", async () => {
    const failed = setUp();
    failed.github.fail = { match: /^GET user$/, status: 500 };
    expect((await failed.run()).error?.message).toBe("GitHub didn't say your account's ID (500 Something went wrong).");
    expect(failed.cf.deployed).toEqual([]);
    const noId = setUp();
    noId.github.id = Number.NaN;
    expect((await noId.run()).error?.message).toStartWith("GitHub didn't say your account's ID");
    expect(noId.cf.deployed).toEqual([]);
  });

  test("picking an account with no terminal stops it", async () => {
    const other = { id: "fedcba9876543210fedcba9876543210", name: "Work" };
    const t = setUp({ accounts: [[ACCOUNT, other]], answers: ["", undefined] });
    expect((await t.run()).error?.message).toBe("Picking a Cloudflare account needs a terminal.");
    expect(t.cf.deployed).toEqual([]);
  });

  test("wrangler that can't say the accounts gives its own reason, without a login", async () => {
    const t = setUp({ accounts: ["npm couldn't install wrangler (exit 1):\nnetwork down"] });
    expect((await t.run()).error?.message).toBe("npm couldn't install wrangler (exit 1):\nnetwork down");
    expect(t.cf.logins).toBe(0);
  });

  test("wrangler's install is removed however the step ends", async () => {
    const ok = setUp();
    await ok.run();
    expect(ok.cf.closed).toBe(1);
    const failed = setUp({ accounts: ["broken"] });
    await failed.run();
    expect(failed.cf.closed).toBe(1);
    const declined = setUp({ answers: ["n"] });
    await declined.run();
    expect(declined.cf.closed).toBe(0);
  });

  test("an App owned by someone else is refused before the Worker gets anything", async () => {
    const t = setUp();
    Object.assign(t.github.madeApp, { owner: { login: "mallory", type: "User" } });
    const { error } = await t.run();
    expect(error?.message).toStartWith("The App GitHub sent back isn't owned by octo-cat");
    expect(t.cf.secrets).toEqual([]);
  });

  test("no client secret, or an empty one, says so", async () => {
    for (const secret of [undefined, ""]) {
      const t = setUp();
      Object.assign(t.github.madeApp, { client_secret: secret });
      expect((await t.run()).error?.message).toContain("had no client secret");
      expect(t.cf.secrets).toEqual([]);
    }
  });
});

describe("checking the install when GitHub doesn't answer as expected", () => {
  const answer = (status: number, body?: unknown): Promise<Answer> =>
    Promise.resolve({ status, headers: new Map(), body });

  test("each answer that isn't one is said, and asked about again", async () => {
    for (const [method, path, said] of [
      ["GET", "app/installations", "GitHub didn't say where it's installed (500 Oops)."],
      ["POST", "app/installations/7/access_tokens", "GitHub didn't say which repos it's on (500 Oops)."],
      ["GET", "installation/repositories?per_page=100", "GitHub didn't say which repos it's on (500 Oops)."],
    ] as const) {
      const t = setUp({
        answers: [""],
        appAnswer: (m, p) => (m === method && p === path ? answer(500, { message: "Oops" }) : undefined),
      });
      expect((await t.run()).state).toBe("set");
      expect(t.out()).toContain(said);
    }
  });

  test("a listing that fails still revokes the token, and the install is left unchecked", async () => {
    const t = setUp({
      appAnswer: (_m, p) =>
        p.startsWith("installation/repositories") ? Promise.reject(new Error("reset")) : undefined,
    });
    expect((await t.run()).state).toBe("set");
    expect(t.appRequests).toContain("DELETE installation/token 1");
    expect(t.out()).toContain("Where it's installed couldn't be checked from here.");
  });

  test("a revoke GitHub doesn't confirm is said", async () => {
    const t = setUp({ appAnswer: (m) => (m === "DELETE" ? answer(500, { message: "Oops" }) : undefined) });
    expect((await t.run()).state).toBe("installed");
    expect(t.out()).toContain("GitHub didn't confirm revoking the read-only token");
    expect(t.out().split("GitHub didn't confirm revoking").length - 1).toBe(1);
  });

  test("over many checks, an unconfirmed revoke is said only once", async () => {
    const t = setUp({
      answers: [""],
      installation: { selection: "selected", repos: [REPO, "octo-cat/secret"] },
      appAnswer: (m) => (m === "DELETE" ? answer(500, { message: "Oops" }) : undefined),
    });
    expect((await t.run()).state).toBe("set");
    expect(t.appRequests.filter((r) => r.startsWith("DELETE")).length).toBe(INSTALL_POLL_TRIES);
    expect(t.out().split("GitHub didn't confirm revoking").length - 1).toBe(1);
  });
});

describe("an account with no workers.dev subdomain", () => {
  const noSubdomain = {
    problem: "Your Cloudflare account has no workers.dev subdomain yet.",
    noSubdomain: true as const,
  };

  test("hands over to wrangler in the terminal to register one, then deploys as usual", async () => {
    const t = setUp({ deploys: [noSubdomain, { url: WORKER }, { url: WORKER }] });
    expect((await t.run()).state).toBe("installed");
    expect(t.cf.inTerminal).toHaveLength(1);
    expect(t.cf.inTerminal[0]?.name).toBe("tallied-sign-in-stats");
    expect(t.cf.inTerminal[0]?.vars).toEqual(t.cf.deployed[0]?.vars ?? {});
    expect(t.out()).toContain("has no workers.dev subdomain yet, so wrangler will ask you for one now");
    expect(t.out()).toContain("pick one you're happy to show");
    expect(t.variable()).toBe(WORKER);
  });

  test("a registration that doesn't go through stops before any App", async () => {
    const t = setUp({ deploys: [noSubdomain], terminalOk: false });
    expect((await t.run()).error?.message).toBe(
      "wrangler didn't register a workers.dev subdomain: run this again to try again.",
    );
    expect(t.pages).toEqual([]);
    expect(t.cf.deployed).toHaveLength(1);
  });

  test("still none after it stops, with the reason", async () => {
    const t = setUp({ deploys: [noSubdomain, noSubdomain] });
    expect((await t.run()).error?.message).toBe(
      "Your Cloudflare account has no workers.dev subdomain yet. Register one in Cloudflare's dashboard (Workers & Pages), then run this again.",
    );
    expect(t.pages).toEqual([]);
  });
});
