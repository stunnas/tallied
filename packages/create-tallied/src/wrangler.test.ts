import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WORKER_SOURCE, WRANGLER_LOCK, WRANGLER_PACKAGE } from "./carried.ts";
import {
  COMPATIBILITY_DATE,
  colourOn,
  deployedUrl,
  nodeProblem,
  npmCommand,
  parseWhoami,
  pinnedVersion,
  printable,
  realCloudflare,
  saysNoSubdomain,
  tail,
  workerConfig,
  workerName,
  wranglerEnv,
} from "./wrangler.ts";

describe("the carried wrangler project", () => {
  test("pins one exact wrangler, which the lockfile locks with every package's integrity hash", () => {
    const version = pinnedVersion(WRANGLER_PACKAGE);
    const lock = JSON.parse(WRANGLER_LOCK);
    expect(lock.lockfileVersion).toBe(3);
    expect(lock.packages[""].dependencies).toEqual({ wrangler: version });
    expect(lock.packages["node_modules/wrangler"].version).toBe(version);
    for (const [path, entry] of Object.entries(lock.packages as Record<string, Record<string, string>>)) {
      if (path === "") continue;
      expect(entry.resolved).toStartWith("https://registry.npmjs.org/");
      expect(entry.integrity).toStartWith("sha512-");
    }
  });

  test("each override replaces one exact request that something in the tree still makes, with one exact version", () => {
    const overrides = (JSON.parse(WRANGLER_PACKAGE).overrides ?? {}) as Record<string, unknown>;
    const lock = JSON.parse(WRANGLER_LOCK) as { packages: Record<string, { dependencies?: Record<string, string> }> };
    for (const [selector, to] of Object.entries(overrides)) {
      // "name@x.y.z": "x.y.z", so it does nothing once that exact version stops being asked for.
      const [, name, from] = /^((?:@[a-z0-9-]+\/)?[a-z0-9.-]+)@(\d+\.\d+\.\d+)$/.exec(selector) ?? [];
      expect(name, `override ${selector} names one package at one exact version`).toBeDefined();
      expect(String(to), `override ${selector} gives one exact version`).toMatch(/^\d+\.\d+\.\d+$/);
      // Stale once no package asks for the overridden version: remove the override then (src/wrangler.ts says why).
      // Checked first, so a newer wrangler asking for any other version fails with this, whatever it installs.
      const asked = Object.values(lock.packages).some((entry) => entry.dependencies?.[name ?? ""] === from);
      expect(asked, `nothing asks for ${selector} any more: remove its override`).toBe(true);
      // Every locked copy of the package, top level or nested: the override's version, and none at the one replaced.
      const copies = Object.entries(lock.packages as Record<string, { version?: string }>)
        .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
        .map(([, entry]) => entry.version);
      expect(copies, `override ${selector}: the lock has no ${name} at ${String(to)}`).toContain(String(to));
      expect(copies, `override ${selector}: the lock still has ${name} ${from}`).not.toContain(from);
    }
  });

  test("a range, or no wrangler, isn't a pin", () => {
    expect(() => pinnedVersion('{"dependencies":{"wrangler":"^4.0.0"}}')).toThrow();
    expect(() => pinnedVersion("{}")).toThrow();
  });

  test("the Worker's source is packages/worker's file, with no imports, since it's deployed alone", async () => {
    const file = await readFile(new URL("../../worker/src/worker.ts", import.meta.url), "utf8");
    expect(WORKER_SOURCE).toBe(file);
    expect(WORKER_SOURCE.length).toBeGreaterThan(0);
    expect(WORKER_SOURCE).not.toMatch(/^\s*import\b/m);
    expect(WORKER_SOURCE).not.toMatch(/^\s*export\s.*\sfrom\s/m);
  });
});

describe("nodeProblem", () => {
  test("takes 22.12 and later", () => {
    for (const version of ["v22.12.0", "22.21.1", "v23.5.0", "v24.0.0"]) expect(nodeProblem(version)).toBeUndefined();
  });

  test("refuses earlier ones, and ones it can't read, saying which this is", () => {
    for (const version of ["v22.11.0", "v20.14.0", "v18.20.0"])
      expect(nodeProblem(version)).toContain(`this is Node ${version.slice(1)}`);
    expect(nodeProblem("")).toContain("this is Node unknown");
    expect(nodeProblem("vX")).toContain("this is Node X");
  });
});

describe("npmCommand", () => {
  test("through the npm that started the command, with Node, on any platform", () => {
    for (const platform of ["darwin", "linux", "win32"] as const)
      expect(npmCommand(["ci"], platform, "/usr/lib/node_modules/npm/bin/npm-cli.js", "/bin/node")).toEqual([
        "/bin/node",
        ["/usr/lib/node_modules/npm/bin/npm-cli.js", "ci"],
      ]);
  });

  test("else npm on macOS and Linux, and nothing on Windows, where npm can't start without a shell", () => {
    expect(npmCommand(["ci"], "darwin", undefined, "/bin/node")).toEqual(["npm", ["ci"]]);
    expect(npmCommand(["ci"], "linux", "/x/pnpm.cjs", "/bin/node")).toEqual(["npm", ["ci"]]);
    expect(npmCommand(["ci"], "win32", undefined, "C:\\node.exe")).toBeUndefined();
    expect(npmCommand(["ci"], "win32", "C:\\x\\yarn.js", "C:\\node.exe")).toBeUndefined();
  });
});

describe("wranglerEnv", () => {
  test("passes on only what npm and wrangler need, never a token", () => {
    const env = wranglerEnv(
      {
        PATH: "/bin",
        HOME: "/home/x",
        HTTPS_PROXY: "http://proxy",
        GH_TOKEN: "t1",
        GITHUB_TOKEN: "t2",
        CLOUDFLARE_API_TOKEN: "t3",
        npm_config__authToken: "t4",
        WRANGLER_LOG: "debug",
      },
      "0123456789abcdef0123456789abcdef",
    );
    expect(env).toEqual({
      PATH: "/bin",
      HOME: "/home/x",
      HTTPS_PROXY: "http://proxy",
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_HIDE_BANNER: "true",
      FORCE_COLOR: "0",
      CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    });
    expect(wranglerEnv({}, undefined, true).FORCE_COLOR).toBe("1");
    expect(wranglerEnv({}).CLOUDFLARE_ACCOUNT_ID).toBeUndefined();
  });
});

describe("workerName", () => {
  test("one per repo, as a workers.dev address takes it", () => {
    expect(workerName("stats")).toBe("tallied-sign-in-stats");
    expect(workerName("My_Stats.v2")).toBe("tallied-sign-in-my-stats-v2");
    expect(workerName("--x--")).toBe("tallied-sign-in-x");
    expect(workerName("___")).toBe("tallied-sign-in");
    const long = workerName("a".repeat(100));
    expect(long.length).toBeLessThanOrEqual(63);
    expect(long).toMatch(/^[a-z0-9-]+[a-z0-9]$/);
  });
});

describe("parseWhoami", () => {
  const id = "0123456789abcdef0123456789abcdef";

  test("reads the accounts, keeping only IDs of Cloudflare's form and printable names", () => {
    const accounts = [{ id, name: "Mine\u001b[31m" }, { id: "../x" }, { name: "No ID" }, null];
    expect(parseWhoami(JSON.stringify({ loggedIn: true, accounts }))).toEqual({ accounts: [{ id, name: "Mine" }] });
    expect(parseWhoami(JSON.stringify({ accounts: [{ id }] }))).toEqual({ accounts: [{ id, name: id }] });
  });

  test("a login that isn't there", () => {
    expect(parseWhoami('{"loggedIn":false}')).toEqual({ signedOut: true });
  });

  test("undefined for anything else", () => {
    for (const text of ["", "not json", "[]", "null", '{"accounts":"x"}']) expect(parseWhoami(text)).toBeUndefined();
  });
});

describe("deployedUrl", () => {
  const output = [
    "Uploaded tallied-sign-in-stats (1.20 sec)",
    "  https://tallied-sign-in-stats.octo-cat.workers.dev",
    "Current Version ID: 00000000-0000-0000-0000-000000000000",
  ].join("\n");

  test("finds this Worker's workers.dev address", () => {
    expect(deployedUrl(output, "tallied-sign-in-stats")).toBe("https://tallied-sign-in-stats.octo-cat.workers.dev");
  });

  test("not another Worker's, nor one that runs on past workers.dev", () => {
    expect(deployedUrl(output, "tallied-sign-in")).toBeUndefined();
    expect(deployedUrl("https://tallied-sign-in-stats.x.workers.dev.evil.example", "tallied-sign-in-stats")).toBe(
      undefined,
    );
  });
});

describe("workerConfig", () => {
  test("the source beside it, workers.dev on, preview addresses off, and only the settings given", () => {
    expect(JSON.parse(workerConfig("tallied-sign-in-stats", { OWNER_ID: "1" }))).toEqual({
      name: "tallied-sign-in-stats",
      main: "worker.ts",
      compatibility_date: COMPATIBILITY_DATE,
      workers_dev: true,
      preview_urls: false,
      vars: { OWNER_ID: "1" },
    });
  });
});

describe("printable with colour", () => {
  const esc = String.fromCharCode(27);

  test("keeps colour and style codes, and resets them at the end", () => {
    expect(printable(`${esc}[31m✘ ${esc}[1;4mERROR${esc}[0m done`, true)).toBe(
      `${esc}[31m✘ ${esc}[1;4mERROR${esc}[0m done${esc}[0m`,
    );
  });

  test("removes whole, text included, whatever moves the cursor, clears, titles the window, links, resets, hides text or uses extended colours", () => {
    const steering = [
      `${esc}[2A`,
      `${esc}[2K`,
      `${esc}[H`,
      `${esc}]0;fake title${String.fromCharCode(7)}`,
      `${esc}]8;;https://evil.example${esc}\\`,
      `${esc}c`,
    ];
    for (const sequence of [...steering, `${esc}[8m`, `${esc}[38;5;200m`, `${esc}[?25l`])
      expect(printable(`a${sequence}b`, true)).toBe("ab");
  });

  test("an unfinished title stops at its line, so the rest still shows", () => {
    expect(printable(`a${esc}]0;title\nnext line`, true)).toBe("a\nnext line");
  });

  test("plain text gets no reset, and without colour every code goes", () => {
    expect(printable("plain", true)).toBe("plain");
    expect(printable(`${esc}[31mred${esc}[0m`)).toBe("red");
  });
});

describe("colourOn", () => {
  test("only in a terminal, and only while NO_COLOR is unset or empty", () => {
    expect(colourOn(true, {})).toBe(true);
    expect(colourOn(true, { NO_COLOR: "" })).toBe(true);
    expect(colourOn(true, { NO_COLOR: "1" })).toBe(false);
    // A terminal that can't read escape codes, such as Emacs' shell.
    expect(colourOn(true, { TERM: "dumb" })).toBe(false);
    expect(colourOn(true, { TERM: "xterm-256color" })).toBe(true);
    for (const isTTY of [false, undefined]) {
      expect(colourOn(isTTY, {})).toBe(false);
      expect(colourOn(isTTY, { NO_COLOR: "1" })).toBe(false);
    }
  });
});

describe("saysNoSubdomain", () => {
  test("knows wrangler's message for an account without one", () => {
    expect(saysNoSubdomain("...or register a workers.dev subdomain here:\nhttps://dash.cloudflare.com/x")).toBe(true);
    expect(saysNoSubdomain("Authentication error [code: 10000]")).toBe(false);
  });
});

describe("tail and printable", () => {
  test("the last lines of both outputs, without control characters", () => {
    const ran = { code: 1, stdout: "a\nb", stderr: "c\nd\u001b]0;x\u0007\ne" };
    expect(tail(ran, 2)).toBe("d\ne");
    expect(printable("a\tb\nc\u009b")).toBe("ab\nc");
    expect(printable("\u001b[31m✘ \u001b[41;31m[\u001b[41;97mERROR\u001b[41;31m]\u001b[0m \u001b[1mYou\u001b[0m")).toBe(
      "✘ [ERROR] You",
    );
  });
});

/**
 * A fake npm whose `ci` installs a fake wrangler. That wrangler records each run (its arguments, stdin, environment,
 * the files beside it and its folder) in a log, and answers as the real one does for whoami, deploy and secret put.
 */
async function fakeHost(
  options: {
    npmFails?: boolean;
    whoami?: string;
    deploy?: "quiet" | "fail" | "no-subdomain";
    loginExit?: number;
    colour?: boolean;
  } = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "tallied-wrangler-test-"));
  const log = join(dir, "log.jsonl");
  const fakeWrangler = `
const fs = require("node:fs");
const args = process.argv.slice(2);
const stdin = args[0] === "secret" ? fs.readFileSync(0, "utf8") : "";
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({
  args, stdin, cwd: process.cwd(), files: fs.readdirSync(process.cwd()).sort(), env: process.env,
}) + "\\n");
if (args[0] === "login") process.exit(${options.loginExit ?? 0});
if (args[0] === "whoami") console.log(${JSON.stringify(options.whoami ?? '{"loggedIn":true,"accounts":[{"id":"0123456789abcdef0123456789abcdef","name":"Mine"}]}')});
if (args[0] === "deploy" && ${JSON.stringify(options.deploy ?? "")} === "fail") { console.error("\\u001b[31m✘ [ERROR]\\u001b[0m no workers.dev subdomain"); process.exit(2); }
if (args[0] === "deploy" && ${JSON.stringify(options.deploy ?? "")} === "no-subdomain") { console.error("\\u001b[31m✘ [ERROR]\\u001b[0m You can either deploy your worker to one or more routes by specifying them in your wrangler.json file, or register a \\u001b[1mworkers.dev\\u001b[22m subdomain here:"); process.exit(1); }
if (args[0] === "deploy" && ${JSON.stringify(options.deploy ?? "")} === "quiet") console.log("Uploaded");
else if (args[0] === "deploy") console.log("Uploaded\\n  " + (process.env.FORCE_COLOR === "1" ? "\\u001b[4mhttps://\\u001b[1m" : "https://") + JSON.parse(fs.readFileSync("wrangler.json", "utf8")).name + (process.env.FORCE_COLOR === "1" ? "\\u001b[22m" : "") + ".octo-cat.workers.dev" + (process.env.FORCE_COLOR === "1" ? "\\u001b[24m" : ""));
`;
  const fakeNpm = join(dir, "npm.cjs");
  await writeFile(
    fakeNpm,
    `
const fs = require("node:fs");
const path = require("node:path");
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({
  npm: process.argv.slice(2), cwd: process.cwd(), files: fs.readdirSync(process.cwd()).sort(), env: process.env,
}) + "\\n");
if (${options.npmFails === true}) { console.error("npm ERR! network down"); process.exit(1); }
fs.mkdirSync(path.join("node_modules", "wrangler", "bin"), { recursive: true });
fs.writeFileSync(path.join("node_modules", "wrangler", "bin", "wrangler.js"), ${JSON.stringify(fakeWrangler)});
`,
  );
  const host = {
    nodePath: process.execPath,
    npm: (args: readonly string[]): [string, string[]] => [process.execPath, [fakeNpm, ...args]],
    env: { ...process.env, GH_TOKEN: "ghp_not_for_wrangler" },
    colour: options.colour === true,
  };
  const entries = async () =>
    (await readFile(log, "utf8").catch(() => ""))
      .trim()
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line));
  const cloudflare = realCloudflare(
    { workerSource: WORKER_SOURCE, wranglerPackage: WRANGLER_PACKAGE, wranglerLock: WRANGLER_LOCK },
    host,
  );
  return { cloudflare, entries, cleanUp: () => rm(dir, { recursive: true, force: true }) };
}

describe("realCloudflare", () => {
  test("installs the carried project once, with install scripts off, then runs that wrangler", async () => {
    const t = await fakeHost();
    try {
      expect(await t.cloudflare.accounts()).toEqual({
        accounts: [{ id: "0123456789abcdef0123456789abcdef", name: "Mine" }],
      });
      await t.cloudflare.putSecret(
        "0123456789abcdef0123456789abcdef",
        "tallied-sign-in-stats",
        "CLIENT_SECRET",
        "s3cret",
      );
      const [install, whoami] = await t.entries();
      expect(install.npm).toEqual(["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
      expect(install.files).toEqual(["package-lock.json", "package.json"]);
      expect(whoami.args).toEqual(["whoami", "--json"]);
      expect((await t.entries()).filter((e) => e.npm !== undefined)).toHaveLength(1);
      await t.cloudflare.close();
      expect(existsSync(install.cwd)).toBe(false);
    } finally {
      await t.cleanUp();
    }
  });

  test("deploys from a private folder holding only the Worker and its config, removed afterwards", async () => {
    const t = await fakeHost();
    try {
      const deployed = await t.cloudflare.deploy("0123456789abcdef0123456789abcdef", "tallied-sign-in-stats", {
        OWNER_ID: "1",
      });
      expect(deployed).toEqual({ url: "https://tallied-sign-in-stats.octo-cat.workers.dev" });
      const run = (await t.entries()).find((e) => e.args?.[0] === "deploy");
      expect(run.files).toEqual(["worker.ts", "wrangler.json"]);
      expect(existsSync(run.cwd)).toBe(false);
      expect(run.env.CLOUDFLARE_ACCOUNT_ID).toBe("0123456789abcdef0123456789abcdef");
      expect(run.env.WRANGLER_SEND_METRICS).toBe("false");
    } finally {
      await t.cloudflare.close();
      await t.cleanUp();
    }
  });

  test("a secret goes on stdin, never as an argument, and no GitHub token reaches npm or wrangler", async () => {
    const t = await fakeHost();
    try {
      expect(await t.cloudflare.putSecret("0123456789abcdef0123456789abcdef", "w", "CLIENT_SECRET", "s3cret")).toBe(
        true,
      );
      const entries = await t.entries();
      const put = entries.find((e) => e.args?.[0] === "secret");
      expect(put.args).toEqual(["secret", "put", "CLIENT_SECRET", "--name", "w"]);
      expect(put.stdin).toBe("s3cret");
      for (const entry of entries) expect(entry.env.GH_TOKEN).toBeUndefined();
    } finally {
      await t.cloudflare.close();
      await t.cleanUp();
    }
  });

  test("a login that isn't there, and an install that fails, are told apart", async () => {
    const signedOut = await fakeHost({ whoami: '{"loggedIn":false}' });
    const failing = await fakeHost({ npmFails: true });
    try {
      expect(await signedOut.cloudflare.accounts()).toEqual({ signedOut: true });
      const answer = await failing.cloudflare.accounts();
      expect("problem" in answer && answer.problem).toContain("npm couldn't install wrangler (exit 1):");
      expect("problem" in answer && answer.problem).toContain("npm ERR! network down");
      const deployed = await failing.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", {});
      expect("problem" in deployed && deployed.problem).toContain("npm couldn't install wrangler");
      const [install] = await failing.entries();
      await failing.cloudflare.close();
      expect(existsSync(install.cwd)).toBe(false);
    } finally {
      await signedOut.cloudflare.close();
      await failing.cloudflare.close();
      await signedOut.cleanUp();
      await failing.cleanUp();
    }
  });

  test("a deploy that prints no address, or fails, says which", async () => {
    const quiet = await fakeHost({ deploy: "quiet" });
    const failing = await fakeHost({ deploy: "fail" });
    try {
      expect(await quiet.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", {})).toEqual({
        problem: "wrangler deployed the Worker but didn't print its workers.dev address.",
      });
      const failed = await failing.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", {});
      expect("problem" in failed && failed.problem).toBe(
        "wrangler couldn't deploy the Worker (exit 2):\n✘ [ERROR] no workers.dev subdomain",
      );
    } finally {
      await quiet.cloudflare.close();
      await failing.cloudflare.close();
      await quiet.cleanUp();
      await failing.cleanUp();
    }
  });

  test("an account with no workers.dev subdomain says so, and a deploy with the terminal runs the same deploy", async () => {
    const t = await fakeHost({ deploy: "no-subdomain" });
    try {
      expect(await t.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", { OWNER_ID: "1" })).toEqual({
        problem: "Your Cloudflare account has no workers.dev subdomain yet.",
        noSubdomain: true,
      });
      expect(await t.cloudflare.deployInTerminal("0123456789abcdef0123456789abcdef", "w", { OWNER_ID: "1" })).toBe(
        false,
      );
      const runs = (await t.entries()).filter((e) => e.args?.[0] === "deploy");
      expect(runs).toHaveLength(2);
      expect(runs[1].files).toEqual(["worker.ts", "wrangler.json"]);
      expect(runs[1].env.CLOUDFLARE_ACCOUNT_ID).toBe("0123456789abcdef0123456789abcdef");
      expect(runs[1].env.FORCE_COLOR).toBe("0");
    } finally {
      await t.cloudflare.close();
      await t.cleanUp();
    }
  });

  test("in a terminal that shows colour, wrangler is asked for colour and its failure keeps it", async () => {
    const t = await fakeHost({ deploy: "fail", colour: true });
    try {
      const failed = await t.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", {});
      expect("problem" in failed && failed.problem.endsWith(`${String.fromCharCode(27)}[0m`)).toBe(true);
      expect("problem" in failed && failed.problem).toContain(
        `${String.fromCharCode(27)}[31m✘ [ERROR]${String.fromCharCode(27)}[0m`,
      );
      const run = (await t.entries()).find((e) => e.args?.[0] === "deploy");
      expect(run.env.FORCE_COLOR).toBe("1");
    } finally {
      await t.cloudflare.close();
      await t.cleanUp();
    }
  });

  test("styled output still gives the address and the missing subdomain", async () => {
    const t = await fakeHost({ colour: true });
    const none = await fakeHost({ colour: true, deploy: "no-subdomain" });
    try {
      expect(await t.cloudflare.deploy("0123456789abcdef0123456789abcdef", "tallied-sign-in-stats", {})).toEqual({
        url: "https://tallied-sign-in-stats.octo-cat.workers.dev",
      });
      const missing = await none.cloudflare.deploy("0123456789abcdef0123456789abcdef", "w", {});
      expect("noSubdomain" in missing).toBe(true);
    } finally {
      await t.cloudflare.close();
      await none.cloudflare.close();
      await t.cleanUp();
      await none.cleanUp();
    }
  });

  test("a deploy with the terminal that goes through gives true", async () => {
    const t = await fakeHost();
    try {
      expect(await t.cloudflare.deployInTerminal("0123456789abcdef0123456789abcdef", "w", {})).toBe(true);
    } finally {
      await t.cloudflare.close();
      await t.cleanUp();
    }
  });

  test("login asks only the scopes deploying needs, with the same narrow environment", async () => {
    const t = await fakeHost();
    const refused = await fakeHost({ loginExit: 1 });
    try {
      expect(await t.cloudflare.login()).toBe(true);
      const run = (await t.entries()).find((e) => e.args?.[0] === "login");
      expect(run.args).toEqual([
        "login",
        "--scopes",
        "account:read",
        "user:read",
        "workers:write",
        "workers_scripts:write",
      ]);
      expect(run.env.GH_TOKEN).toBeUndefined();
      expect(run.env.WRANGLER_SEND_METRICS).toBe("false");
      expect(await refused.cloudflare.login()).toBe(false);
    } finally {
      await t.cloudflare.close();
      await refused.cloudflare.close();
      await t.cleanUp();
      await refused.cleanUp();
    }
  });
});
