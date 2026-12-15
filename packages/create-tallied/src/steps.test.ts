import { describe, expect, test } from "bun:test";
import { SetupError } from "./errors.ts";
import { FakeGitHub } from "./fake-github.ts";
import { NoAnswer } from "./github.ts";
import { ENVIRONMENTS, setUp } from "./steps.ts";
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
const MAIN_ONLY = { custom: true, policies: [{ name: "main", type: "branch" }] };

describe("a first setup", () => {
  test("creates a public repo, adds every file, turns on Pages and limits both environments to the default branch", async () => {
    const github = new FakeGitHub();
    const { error, done, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(done).toEqual({
      repo: "octo-cat/stats",
      site: "https://octo-cat.github.io/stats/",
      runApp: "left",
      signIn: "left",
      firstRun: "left",
    });
    const repo = github.repos.get("octo-cat/stats");
    expect(repo?.private).toBe(false);
    expect([...(repo?.files.keys() ?? [])]).toEqual(PATHS);
    expect(repo?.pages?.build_type).toBe("workflow");
    for (const name of ENVIRONMENTS) expect(repo?.envs.get(name)).toEqual(MAIN_ONLY);
    expect(out).toContain("Created octo-cat/stats (public).");
    expect(out).toContain("The tallied-sources environment is now limited to main.");
  });

  test("adds tallied.yml first, since it marks the repo as Tallied's", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const puts = github.writes.filter((write) => write.startsWith("PUT repos/octo-cat/stats/contents/"));
    expect(puts[0]).toBe("PUT repos/octo-cat/stats/contents/tallied.yml");
  });

  test("writes the time zone into tallied.yml, and the template's other files as they are", async () => {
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

  test("the README points to the site, the guide, and where an unfinished setup carries on", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const readme = github.repos.get("octo-cat/stats")?.files.get("README.md") ?? "";
    expect(readme).toStartWith("# octo-cat's Tallied stats");
    expect(readme).toContain("https://octo-cat.github.io/stats/");
    expect(readme).toContain("#step-4-create-your-github-app");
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
    expect(out).toContain("octo-cat/stats (public) already exists and has a tallied.yml");
    expect(out).toContain("GitHub Pages is already on.");
    expect(out).toContain("The tallied-sources environment is already limited to main.");
  });

  test("carries on after stopping partway through the files, keeping what's there", async () => {
    const github = new FakeGitHub();
    github.fail = { match: /^PUT .*contents\/\.github\/workflows\/freshness\.yml$/, status: 502 };
    const first = await runSetup(github);
    expect((first.error as Error).message).toBe(
      "GitHub didn't add .github/workflows/freshness.yml (502 Something went wrong).",
    );
    github.fail = undefined;
    const second = await runSetup(github);
    expect(second.error).toBeUndefined();
    expect([...(github.repos.get("octo-cat/stats")?.files.keys() ?? [])].sort()).toEqual([...PATHS].sort());
    expect(second.out).toContain(".github/workflows/tallied.yml is already there: kept as it is.");
  });

  test("never overwrites a file already there", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", { files: new Map([["tallied.yml", "my own config"]]) });
    const { error } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(github.repos.get("octo-cat/stats")?.files.get("tallied.yml")).toBe("my own config");
    expect(github.writes).not.toContain("PUT repos/octo-cat/stats/contents/tallied.yml");
  });

  test("sets up an existing empty repo, saying whether it's private", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats");
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(out).toContain("octo-cat/stats (public) already exists and is empty");
    expect(github.writes).not.toContain("POST user/repos");
  });

  test("limits an environment any branch could deploy to, keeping its reviewers, wait timer, self-review and admin bypass", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const repo = github.repos.get("octo-cat/stats");
    const protections = {
      waitTimer: 5,
      reviewers: [
        { type: "User", id: 42 },
        { type: "Team", id: 7 },
      ],
      preventSelfReview: true,
      canAdminsBypass: false,
    };
    repo?.envs.set("tallied-sources", { custom: false, policies: [], ...protections });
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(repo?.envs.get("tallied-sources")).toEqual({ ...MAIN_ONLY, ...protections });
    expect(out).toContain("The tallied-sources environment is now limited to main.");
  });

  test("names other branches and tags an environment also allows, and doesn't call it limited", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const repo = github.repos.get("octo-cat/stats");
    repo?.envs.set("tallied-sources", {
      custom: true,
      policies: [
        { name: "main", type: "branch" },
        { name: "v*", type: "tag" },
      ],
    });
    repo?.envs.set("github-pages", {
      custom: true,
      policies: [
        { name: "dev", type: "branch" },
        { name: "main", type: "tag" },
      ],
    });
    const { error, out } = await runSetup(github);
    expect(error).toBeUndefined();
    expect(out).toContain(
      "The tallied-sources environment lets main deploy, and also tag v*: remove that in Settings → Environments → tallied-sources unless you meant it.",
    );
    // A tag named like the branch isn't the branch: the branch is added, and the tag named.
    expect(out).toContain("The github-pages environment lets main deploy, and also dev, tag main: remove those");
    expect(repo?.envs.get("github-pages")?.policies).toContainEqual({ name: "main", type: "branch" });
    expect(out).not.toContain("already limited");
  });

  test("switches Pages published from a branch to the workflow", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", {
      files: new Map([["tallied.yml", "x"]]),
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
    const error = result.error as SetupError;
    return { message: error.message, retry: error.retry, writes: github.writes };
  };

  test("an existing repo that isn't a Tallied repo, writing nothing, and not worth retrying", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", { files: new Map([["index.html", "<p>"]]) });
    const { message, retry, writes } = await refused(github);
    expect(message).toBe(
      "octo-cat/stats already exists and isn't a Tallied repo. Pick another name, or set it up by hand.",
    );
    expect(retry).toBe(false);
    expect(writes).toEqual([]);
  });

  test("a name GitHub follows to a repo renamed or moved elsewhere, such as to an organization", async () => {
    const github = new FakeGitHub();
    github.repos.set("octo-cat/stats", {
      ...github.addRepo("moved"),
      owner: "acme",
      ownerType: "Organization",
      name: "stats",
    });
    const { message, writes } = await refused(github);
    expect(message).toBe("octo-cat/stats now points to acme/stats: it was renamed or moved. Pick another name.");
    expect(writes).toEqual([]);
  });

  test("an archived repo", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", { archived: true });
    expect((await refused(github)).message).toContain("is archived");
  });

  test("an organization's login", async () => {
    const github = new FakeGitHub();
    github.type = "Organization";
    const { message, retry } = await refused(github);
    expect(message).toBe("octo-cat isn't a personal account: Tallied's repo must be owned by a person.");
    expect(retry).toBe(false);
  });

  test("a login GitHub refuses", async () => {
    const github = new FakeGitHub();
    github.signedIn = false;
    expect((await refused(github)).message).toBe("gh's login was refused. Run `gh auth login`, then run this again.");
  });

  test("gh with no login, or that can't reach GitHub, by its exit code", async () => {
    for (const [code, message] of [
      [4, "gh isn't signed in. Run `gh auth login`, then run this again."],
      [1, "gh couldn't reach GitHub (exit 1). Check `gh auth status` and your connection, then run this again."],
    ] as const) {
      const github = new FakeGitHub();
      github.api = async () => {
        throw new NoAnswer(code, "GET user");
      };
      expect((await refused(github)).message).toBe(message);
    }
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

  test("public_repo is enough for the public repo; no repo scope at all isn't", async () => {
    const github = new FakeGitHub();
    github.scopes = "public_repo, workflow";
    expect((await runSetup(github)).error).toBeUndefined();
    const other = new FakeGitHub();
    other.scopes = "gist";
    expect((await refused(other)).message).toBe(
      "gh's login is missing the repo and workflow scope. Run `gh auth refresh -s repo,workflow`, then run this again.",
    );
  });

  test("a login that lists no scopes, or an empty list, goes ahead; a refused workflow file names the scope", async () => {
    for (const scopes of [undefined, "", "  "]) {
      const github = new FakeGitHub();
      github.scopes = scopes;
      expect((await runSetup(github)).error).toBeUndefined();
    }
    const github = new FakeGitHub();
    github.scopes = undefined;
    github.fail = { match: /^PUT .*contents\/\.github\/workflows\//, status: 404 };
    expect((await refused(github)).message).toContain("gh's login needs the workflow scope");
  });
});

describe("when GitHub answers with an error", () => {
  // Each request the setup makes, failing alone: the setup stops with what failed and GitHub's reason, and writes
  // nothing after it.
  const cases: [RegExp, number, string][] = [
    [/^GET user$/, 500, "GitHub didn't say who's signed in (500 Something went wrong)."],
    [
      /^GET repos\/octo-cat\/stats$/,
      500,
      "GitHub didn't say whether octo-cat/stats exists (500 Something went wrong).",
    ],
    [/^POST user\/repos$/, 422, "GitHub didn't create octo-cat/stats (422 Something went wrong)."],
    [/^GET .*contents\/tallied\.yml$/, 500, "GitHub didn't say whether tallied.yml exists (500 Something went wrong)."],
    [/^PUT .*contents\/tallied\.yml$/, 409, "GitHub didn't add tallied.yml (409 Something went wrong)."],
    [/^PUT .*contents\/tallied\.yml$/, 403, "GitHub didn't add tallied.yml (403 Something went wrong)."],
    [/^GET .*\/pages$/, 500, "GitHub didn't say whether Pages is on (500 Something went wrong)."],
    [/^POST .*\/pages$/, 422, "GitHub didn't turn on Pages for octo-cat/stats (422 Something went wrong)."],
    [
      /^GET .*environments\/github-pages$/,
      500,
      "GitHub didn't say whether the github-pages environment exists (500 Something went wrong).",
    ],
    [
      /^PUT .*environments\/github-pages$/,
      422,
      "GitHub didn't set up the github-pages environment (422 Something went wrong).",
    ],
    [
      /^GET .*github-pages\/deployment-branch-policies/,
      500,
      "GitHub didn't list github-pages's branch limits (500 Something went wrong).",
    ],
    [
      /^POST .*github-pages\/deployment-branch-policies$/,
      422,
      "GitHub didn't let main deploy to github-pages (422 Something went wrong).",
    ],
  ];
  for (const [match, status, message] of cases)
    test(`${match.source} answering ${status}`, async () => {
      const github = new FakeGitHub();
      github.fail = { match, status };
      const { error } = await runSetup(github);
      expect(error).toBeInstanceOf(SetupError);
      expect((error as Error).message).toBe(message);
      // Nothing is written after the failing request, whether it was a read or a write.
      const failedAt = github.requests.findIndex((request) => match.test(request));
      expect(failedAt).toBeGreaterThanOrEqual(0);
      expect(github.requests.slice(failedAt + 1).filter((request) => !request.startsWith("GET "))).toEqual([]);
    });

  test("an existing repo whose tallied.yml can't be looked up", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats");
    github.fail = { match: /^GET .*contents\/tallied\.yml$/, status: 500 };
    const { error } = await runSetup(github);
    expect((error as Error).message).toBe(
      "GitHub didn't say whether octo-cat/stats has a tallied.yml (500 Something went wrong).",
    );
    expect(github.writes).toEqual([]);
  });

  test("an existing repo not owned by a person, under the same name", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", { ownerType: "Organization" });
    const { error } = await runSetup(github);
    expect((error as SetupError).message).toBe("octo-cat/stats isn't owned by a person: Tallied's repo must be.");
    expect((error as SetupError).retry).toBe(false);
  });

  test("a repo answer without a default branch, new or existing", async () => {
    for (const existing of [false, true]) {
      const github = new FakeGitHub();
      if (existing) github.addRepo("stats");
      github.noDefaultBranch = true;
      const { error } = await runSetup(github);
      expect((error as Error).message).toBe("GitHub didn't say octo-cat/stats's default branch.");
    }
  });

  test("gh stopped at the time limit says so", async () => {
    const github = new FakeGitHub();
    github.api = async () => {
      throw new NoAnswer(124, "GET user");
    };
    const { error } = await runSetup(github);
    expect((error as Error).message).toBe(
      "gh didn't get an answer from GitHub in time. Check your connection, then run this again.",
    );
  });

  test("an existing repo whose files can't be listed isn't taken for one that isn't Tallied's", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", { files: new Map([["index.html", "<p>"]]) });
    github.fail = { match: /^GET .*contents\/$/, status: 503 };
    const { error } = await runSetup(github);
    expect((error as Error).message).toBe(
      "GitHub didn't say whether octo-cat/stats has files (503 Something went wrong).",
    );
  });

  test("Pages switching to the workflow refused", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", {
      files: new Map([["tallied.yml", "x"]]),
      pages: { build_type: "legacy", html_url: "https://octo-cat.github.io/stats/" },
    });
    github.fail = { match: /^PUT .*\/pages$/, status: 400 };
    expect(((await runSetup(github)).error as Error).message).toBe(
      "GitHub didn't switch Pages to the workflow (400 Something went wrong).",
    );
  });

  test("a Pages site without an HTTPS address", async () => {
    const github = new FakeGitHub();
    github.addRepo("stats", {
      files: new Map([["tallied.yml", "x"]]),
      pages: { build_type: "workflow", html_url: "http://stats.example.com/" },
    });
    expect(((await runSetup(github)).error as Error).message).toBe(
      "The Pages site has no HTTPS address: turn on Enforce HTTPS in Settings → Pages, then run this again.",
    );
  });

  test("more branch limits than one listing reads", async () => {
    const github = new FakeGitHub();
    await runSetup(github);
    const env = github.repos.get("octo-cat/stats")?.envs.get("github-pages");
    for (let i = 0; i < 100; i++) env?.policies.push({ name: `b${i}`, type: "branch" });
    const api = github.api;
    github.api = async (method, path, body) => {
      const answer = await api(method, path, body);
      if (!path.includes("github-pages/deployment-branch-policies") || method !== "GET") return answer;
      const listed = (answer.body as { branch_policies: unknown[] }).branch_policies.slice(0, 100);
      return { ...answer, body: { total_count: 101, branch_policies: listed } };
    };
    expect(((await runSetup(github)).error as Error).message).toBe(
      "The github-pages environment has more than 100 branch and tag limits: check them in Settings → Environments.",
    );
  });
});
