import { describe, expect, test } from "bun:test";
import {
  COMPATIBILITY_DATE,
  deployedUrl,
  nodeProblem,
  parseAccounts,
  tail,
  WRANGLER_VERSION,
  workerConfig,
  workerName,
  wranglerCommand,
} from "./wrangler.ts";

describe("nodeProblem", () => {
  test("takes 22.19 and later, 23.8 and later, and 24 on", () => {
    for (const version of ["v22.19.0", "22.21.1", "v23.8.0", "v24.0.0", "v25.2.1"])
      expect(nodeProblem(version)).toBeUndefined();
  });

  test("refuses earlier ones, saying which this is", () => {
    for (const version of ["v22.18.0", "v22.0.0", "v23.5.0", "v20.14.0", "v18.20.0"])
      expect(nodeProblem(version)).toContain(`this is Node ${version.slice(1)}`);
  });
});

describe("wranglerCommand", () => {
  const exec = ["--yes", `--package=wrangler@${WRANGLER_VERSION}`, "--", "wrangler", "whoami", "--json"];

  test("through the npm that started the command, with Node, on any platform", () => {
    for (const platform of ["darwin", "linux", "win32"] as const)
      expect(
        wranglerCommand(["whoami", "--json"], platform, "/usr/lib/node_modules/npm/bin/npm-cli.js", "/bin/node"),
      ).toEqual(["/bin/node", ["/usr/lib/node_modules/npm/bin/npm-cli.js", "exec", ...exec]]);
  });

  test("else npx on macOS and Linux, and nothing on Windows, where npx can't start without a shell", () => {
    expect(wranglerCommand(["whoami", "--json"], "darwin", undefined, "/bin/node")).toEqual(["npx", exec]);
    expect(wranglerCommand(["whoami", "--json"], "linux", "/x/pnpm.cjs", "/bin/node")).toEqual(["npx", exec]);
    expect(wranglerCommand(["whoami", "--json"], "win32", undefined, "C:\\node.exe")).toBeUndefined();
    expect(wranglerCommand(["whoami", "--json"], "win32", "C:\\x\\yarn.js", "C:\\node.exe")).toBeUndefined();
  });

  test("pins one exact version", () => {
    expect(WRANGLER_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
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

describe("parseAccounts", () => {
  const id = "0123456789abcdef0123456789abcdef";

  test("reads whoami's accounts", () => {
    const answer = { loggedIn: true, email: "x@example.com", accounts: [{ id, name: "Mine" }] };
    expect(parseAccounts(JSON.stringify(answer))).toEqual([{ id, name: "Mine" }]);
  });

  test("keeps only accounts with an ID of Cloudflare's form, naming one without a name by its ID", () => {
    const accounts = [{ id: "../x" }, { name: "No ID" }, { id }, null];
    expect(parseAccounts(JSON.stringify({ accounts }))).toEqual([{ id, name: id }]);
  });

  test("undefined for anything that isn't an answer", () => {
    for (const text of ["", "not json", "[]", "null", '{"loggedIn":false}', '{"accounts":"x"}'])
      expect(parseAccounts(text)).toBeUndefined();
  });
});

describe("deployedUrl", () => {
  const output = [
    "Total Upload: 9.00 KiB / gzip: 3.28 KiB",
    "Uploaded tallied-sign-in-stats (1.20 sec)",
    "Deployed tallied-sign-in-stats triggers (0.40 sec)",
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
    expect(deployedUrl("Deployed with no address", "tallied-sign-in-stats")).toBeUndefined();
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

describe("tail", () => {
  test("the last lines of both outputs", () => {
    const ran = { code: 1, stdout: "a\nb", stderr: "c\nd\ne" };
    expect(tail(ran, 2)).toBe("d\ne");
    expect(tail(ran)).toBe("a\nb\nc\nd\ne");
  });
});
