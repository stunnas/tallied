import { describe, expect, test } from "bun:test";
import { FakeGitHub } from "./fake-github.ts";
import { ENVIRONMENTS, SetupError, setUp } from "./steps.ts";
import { TEMPLATE } from "./template.ts";

async function runSetup(github: FakeGitHub, timezone = "America/New_York", name = "stats") {
  const lines: string[] = [];
  let error: unknown;
  let done: Awaited<ReturnType<typeof setUp>> | undefined;
  try {
    done = await setUp({ api: github.api, name, timezone, say: (line) => lines.push(line) });
  } catch (e) {
    error = e;
  }
  return { lines, error, done, out: lines.join("\n") };
}

const PATHS = [...TEMPLATE.map((file) => file.path), "README.md"];

describe("a first setup", () => {
  test("creates the public repo, adds every file, turns on Pages and limits both environments to the default branch", async () => {
    const github = new FakeGitHub();
    const { error, done, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(done).toEqual({ repo: "octo-cat/stats", site: "https://octo-cat.github.io/stats/" });
    const repo = github.repos.get("octo-cat/stats");
    expect([...(repo?.files.keys() ?? [])]).toEqual(PATHS);
    expect(repo?.pages?.build_type).toBe("workflow");
    for (const name of ENVIRONMENTS)
      expect(repo?.envs.get(name)).toEqual({ custom: true, policies: [{ name: "main", type: "branch" }] });
    expect(out).toContain("Created octo-cat/stats (public).");
    expect(github.writes[0]).toBe("POST user/repos");
  });

  test("writes the time zone into tallied.yml, and the template's files otherwise as they are", async () => {
    const github = new FakeGitHub();
    await runSetup(github, "Europe/Berlin");
    const files = github.repos.get("octo-cat/stats")?.files;
    expect(files?.get("tallied.yml")).toContain("\ntimezone: Europe/Berlin\n");
    expect(files?.get("tallied.yml")).not.toContain("# timezone:");
    const daily = TEMPLATE.find((file) => file.path === ".github/workflows/tallied.yml");
    expect(files?.get(".github/workflows/tallied.yml")).toBe(daily?.text);
  });

  test("UTC leaves the template's commented time zone, since UTC is the default", async () => {
    const github = new FakeGitHub();
    await runSetup(github, "UTC");
    expect(github.repos.get("octo-cat/stats")?.files.get("tallied.yml")).toContain("# timezone: Europe/Berlin");
  });

  test("the README points to the site and the guide", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const readme = github.repos.get("octo-cat/stats")?.files.get("README.md") ?? "";
    expect(readme).toStartWith("# octo-cat's Tallied stats");
    expect(readme).toContain("https://octo-cat.github.io/stats/");
    expect(readme).toContain("template/README.md");
  });
});

describe("running it again", () => {
  test("changes nothing once everything is done, and says each part is already there", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    github.writes.length = 0;
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(github.writes).toEqual([]);
    expect(out).toContain("already exists and has a tallied.yml");
    expect(out).toContain("GitHub Pages is already on.");
    expect(out).toContain("The tallied-sources environment is already limited to main.");
  });

  test("finishes a setup that stopped partway, keeping the files already there", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", {
      files: new Map([["tallied.yml", "my own config"]]),
      envs: new Map(),
    });
    const { error } = await runSetup(github);
    expect(error).toBeUndefined();
    const repo = github.repos.get("octo-cat/stats");
    expect(repo?.files.get("tallied.yml")).toBe("my own config");
    expect([...(repo?.files.keys() ?? [])].sort()).toEqual([...PATHS].sort());
    expect(github.writes).not.toContain("PUT repos/octo-cat/stats/contents/tallied.yml");
  });

  test("sets up an existing empty repo", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", { files: new Map(), envs: new Map() });
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(out).toContain("already exists and is empty");
    expect(github.writes).not.toContain("POST user/repos");
  });

  test("fixes an environment any branch could deploy to, and points out other branches it allows", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const repo = github.repos.get("octo-cat/stats");
    repo?.envs.set("github-pages", { custom: false, policies: [] });
    repo?.envs.set("tallied-sources", { custom: true, policies: [{ name: "dev", type: "branch" }] });
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(repo?.envs.get("github-pages")).toEqual({ custom: true, policies: [{ name: "main", type: "branch" }] });
    expect(repo?.envs.get("tallied-sources")?.policies.map((p) => p.name)).toEqual(["dev", "main"]);
    expect(out).toContain("It also allows dev: remove it in Settings → Environments → tallied-sources");
  });

  test("switches Pages published from a branch to the workflow", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", {
      files: new Map([["tallied.yml", "x"]]),
      envs: new Map(),
      pages: { build_type: "legacy", html_url: "https://octo-cat.github.io/stats/" },
    });
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(github.repos.get("octo-cat/stats")?.pages?.build_type).toBe("workflow");
    expect(out).toContain("Switched GitHub Pages to publish from the workflow.");
  });

  test("uses the repo's default branch, whatever it's called", async () => {
    const github = new FakeGitHub();
    github.defaultBranch = "trunk";
    await runSetup(github);
    expect(github.repos.get("octo-cat/stats")?.envs.get("tallied-sources")?.policies).toEqual([
      { name: "trunk", type: "branch" },
    ]);
  });
});

describe("what it refuses", () => {
  const refused = async (github: FakeGitHub) => {
    const result = await runSetup(github);
    expect(result.error).toBeInstanceOf(SetupError);
    return { message: (result.error as Error).message, writes: github.writes };
  };

  test("an existing repo that isn't a Tallied repo, writing nothing", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", { files: new Map([["index.html", "<p>"]]), envs: new Map() });
    const { message, writes } = await refused(github);
    expect(message).toBe(
      "octo-cat/stats already exists and isn't a Tallied repo. Pick another name, or set it up by hand.",
    );
    expect(writes).toEqual([]);
  });

  test("an archived repo", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", { files: new Map(), envs: new Map(), archived: true });
    expect((await refused(github)).message).toContain("is archived");
  });

  test("an organization's login", async () => {
    const github = new FakeGitHub();
    github.type = "Organization";
    expect((await refused(github)).message).toBe(
      "octo-cat isn't a personal account: Tallied's repo must be owned by a person.",
    );
  });

  test("gh signed out", async () => {
    const github = new FakeGitHub();
    github.signedIn = false;
    expect((await refused(github)).message).toBe("gh isn't signed in. Run `gh auth login`, then run this again.");
  });

  test("a gh login without the workflow scope, before writing anything", async () => {
    const github = new FakeGitHub();
    github.scopes = "gist, read:org, repo";
    const { message, writes } = await refused(github);
    expect(message).toBe(
      "gh's login is missing the workflow scope. Run `gh auth refresh -s workflow`, then run this again.",
    );
    expect(writes).toEqual([]);
  });

  test("a login that lists no scopes goes ahead, and a refused workflow file names the scope", async () => {
    const github = new FakeGitHub();
    github.scopes = undefined;
    const api = github.api;
    github.api = async (method, path, body) =>
      method === "PUT" && path.includes("contents/.github/workflows/")
        ? { status: 404, headers: new Map(), body: { message: "Not Found" } }
        : api(method, path, body);
    const { message } = await refused(github);
    expect(message).toContain("gh's login needs the workflow scope");
  });
});
