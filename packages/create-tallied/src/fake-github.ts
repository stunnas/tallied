// GitHub in memory, for the setup's tests: one account, its repos, and every write made. It answers the requests the
// setup makes the way GitHub's REST API does, as far as the setup reads them: a repo's full_name, owner and default
// branch; 404 for an empty repo's root and a missing file; 422 for a file that's already there; Pages' 201 and 204;
// an environment's protection rules; and branch policies that need custom policies on (404 otherwise) and refuse a
// duplicate (303). `fail` makes one request answer with an error instead, for the failure paths.

import type { Answer, Api, Method } from "./github.ts";

export interface FakeEnv {
  custom: boolean;
  policies: { name: string; type: string }[];
  /** Kept as the update sends them, to check fixing the branch limit keeps them. */
  waitTimer?: number;
  reviewers?: { type: string; id: number }[];
  preventSelfReview?: boolean;
  canAdminsBypass?: boolean;
}

export interface FakeRepo {
  owner: string;
  ownerType: string;
  name: string;
  private: boolean;
  files: Map<string, string>;
  pages?: { build_type: string; html_url: string };
  envs: Map<string, FakeEnv>;
  archived?: boolean;
}

export class FakeGitHub {
  /** By the name asked for, which differs from the repo's own after a rename or transfer. */
  readonly repos = new Map<string, FakeRepo>();
  readonly writes: string[] = [];
  /** Every request, reads included, in order. */
  readonly requests: string[] = [];
  /** Leaves default_branch out of repo answers, as a broken answer might. */
  noDefaultBranch = false;
  login = "octo-cat";
  type = "User";
  scopes: string | undefined = "gist, read:org, repo, workflow";
  signedIn = true;
  defaultBranch = "main";
  /** Answers a request whose `METHOD path` matches with this status (and GitHub's error message) instead. */
  fail: { readonly match: RegExp; readonly status: number } | undefined;

  api: Api = async (method: Method, path: string, body?: unknown) => {
    this.requests.push(`${method} ${path}`);
    if (method !== "GET") this.writes.push(`${method} ${path}`);
    if (this.fail?.match.test(`${method} ${path}`))
      return { status: this.fail.status, headers: new Map(), body: { message: "Something went wrong" } };
    return this.answer(method, path, body);
  };

  /** A repo in the signed-in account. */
  addRepo(name: string, repo: Partial<FakeRepo> = {}): FakeRepo {
    const made: FakeRepo = {
      owner: this.login,
      ownerType: "User",
      name,
      private: false,
      files: new Map(),
      envs: new Map(),
      ...repo,
    };
    this.repos.set(`${this.login}/${name}`, made);
    return made;
  }

  private answer(method: Method, path: string, body: unknown): Answer {
    const ok = (status: number, json?: unknown, headers: [string, string][] = []): Answer => ({
      status,
      headers: new Map(headers),
      body: json,
    });
    const notFound = ok(404, { message: "Not Found" });
    const b = (body ?? {}) as Record<string, unknown>;
    const repoJson = (repo: FakeRepo) => ({
      full_name: `${repo.owner}/${repo.name}`,
      owner: { login: repo.owner, type: repo.ownerType },
      private: repo.private,
      archived: repo.archived === true,
      ...(this.noDefaultBranch ? {} : { default_branch: this.defaultBranch }),
    });
    if (path === "user") {
      if (!this.signedIn) return ok(401, { message: "Bad credentials" });
      return ok(
        200,
        { login: this.login, type: this.type },
        this.scopes === undefined ? [] : [["x-oauth-scopes", this.scopes]],
      );
    }
    if (method === "POST" && path === "user/repos") {
      const repo = this.addRepo(String(b.name), { private: b.private !== false });
      return ok(201, repoJson(repo));
    }
    const match = /^repos\/([^/]+\/[^/]+)(?:\/([^?]*))?(?:\?.*)?$/.exec(path);
    const repo = match === null ? undefined : this.repos.get(match[1] ?? "");
    if (match === null || repo === undefined) return notFound;
    const rest = match[2] ?? "";
    if (rest === "") return ok(200, repoJson(repo));
    if (rest === "contents/") {
      if (repo.files.size === 0) return ok(404, { message: "This repository is empty." });
      return ok(
        200,
        [...repo.files.keys()].map((file) => ({ path: file })),
      );
    }
    if (rest.startsWith("contents/")) {
      const file = rest.slice("contents/".length);
      if (method === "GET") return repo.files.has(file) ? ok(200, {}) : notFound;
      if (repo.files.has(file)) return ok(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
      repo.files.set(file, Buffer.from(String(b.content), "base64").toString());
      return ok(201, {});
    }
    if (rest === "pages") {
      const html_url = `https://${repo.owner}.github.io/${repo.name}/`;
      if (method === "GET") return repo.pages === undefined ? notFound : ok(200, repo.pages);
      if (method === "POST") {
        if (repo.private)
          return ok(422, { message: "Your current plan does not support GitHub Pages for this repository." });
        repo.pages = { build_type: String(b.build_type), html_url };
        return ok(201, repo.pages);
      }
      if (repo.pages !== undefined) repo.pages.build_type = String(b.build_type);
      return ok(204);
    }
    const env = /^environments\/([^/]+)(\/deployment-branch-policies)?$/.exec(rest);
    if (env === null) return notFound;
    const envName = env[1] ?? "";
    const existing = repo.envs.get(envName);
    if (env[2] === undefined) {
      if (method === "GET") {
        if (existing === undefined) return notFound;
        const rules: unknown[] = [];
        if (existing.waitTimer !== undefined) rules.push({ type: "wait_timer", wait_timer: existing.waitTimer });
        if (existing.reviewers !== undefined)
          rules.push({
            type: "required_reviewers",
            prevent_self_review: existing.preventSelfReview === true,
            reviewers: existing.reviewers.map((r) => ({ type: r.type, reviewer: { id: r.id } })),
          });
        return ok(200, {
          can_admins_bypass: existing.canAdminsBypass !== false,
          protection_rules: rules,
          deployment_branch_policy: existing.custom
            ? { protected_branches: false, custom_branch_policies: true }
            : null,
        });
      }
      // An update replaces the protections with what it's sent, as GitHub's does for the fields it takes.
      const policy = b.deployment_branch_policy as Record<string, unknown> | undefined;
      const updated: FakeEnv = { custom: policy?.custom_branch_policies === true, policies: existing?.policies ?? [] };
      if (typeof b.wait_timer === "number") updated.waitTimer = b.wait_timer;
      if (Array.isArray(b.reviewers)) updated.reviewers = b.reviewers as { type: string; id: number }[];
      if (b.prevent_self_review === true) updated.preventSelfReview = true;
      // Left out, admin bypass goes back to on, as GitHub's does.
      if (b.can_admins_bypass === false) updated.canAdminsBypass = false;
      repo.envs.set(envName, updated);
      return ok(200, {});
    }
    if (existing === undefined || !existing.custom) return notFound;
    if (method === "GET") return ok(200, { total_count: existing.policies.length, branch_policies: existing.policies });
    if (existing.policies.some((p) => p.name === b.name && p.type === b.type)) return ok(303, {});
    existing.policies.push({ name: String(b.name), type: String(b.type) });
    return ok(200, {});
  }
}
