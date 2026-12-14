// GitHub in memory, for the setup's tests: one account, its repos, and every write made. It answers the requests the
// setup makes the way GitHub's REST API does, as far as the setup reads them.
import type { Answer, Api, Method } from "./github.ts";

interface Env {
  custom: boolean;
  policies: { name: string; type: string }[];
}
interface Repo {
  files: Map<string, string>;
  pages?: { build_type: string; html_url: string };
  envs: Map<string, Env>;
  archived?: boolean;
}

export class FakeGitHub {
  readonly repos = new Map<string, Repo>();
  readonly writes: string[] = [];
  login = "octo-cat";
  type = "User";
  scopes: string | undefined = "gist, read:org, repo, workflow";
  signedIn = true;
  defaultBranch = "main";

  api: Api = async (method: Method, path: string, body?: unknown) => {
    if (method !== "GET") this.writes.push(`${method} ${path}`);
    return this.answer(method, path, body);
  };

  private answer(method: Method, path: string, body: unknown): Answer {
    const ok = (status: number, json?: unknown, headers: [string, string][] = []): Answer => ({
      status,
      headers: new Map(headers),
      body: json,
    });
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === "user") {
      if (!this.signedIn) return ok(401, { message: "Requires authentication" });
      return ok(
        200,
        { login: this.login, type: this.type },
        this.scopes === undefined ? [] : [["x-oauth-scopes", this.scopes]],
      );
    }
    if (method === "POST" && path === "user/repos") {
      this.repos.set(`${this.login}/${String(b.name)}`, { files: new Map(), envs: new Map() });
      return ok(201, {});
    }
    const match = /^repos\/([^/]+\/[^/]+)(?:\/(.*))?$/.exec(path);
    const repo = match === null ? undefined : this.repos.get(match[1] ?? "");
    if (match === null || repo === undefined) return ok(404, { message: "Not Found" });
    const name = match[1] ?? "";
    const rest = match[2] ?? "";
    if (rest === "") return ok(200, { default_branch: this.defaultBranch, archived: repo.archived === true });
    if (rest === "contents/") {
      if (repo.files.size === 0) return ok(404, { message: "This repository is empty." });
      return ok(
        200,
        [...repo.files.keys()].map((file) => ({ path: file })),
      );
    }
    if (rest.startsWith("contents/")) {
      const file = rest.slice("contents/".length);
      if (method === "GET") return repo.files.has(file) ? ok(200, {}) : ok(404, { message: "Not Found" });
      if (repo.files.has(file)) return ok(422, { message: "sha wasn't supplied" });
      repo.files.set(file, Buffer.from(String(b.content), "base64").toString());
      return ok(201, {});
    }
    if (rest === "pages") {
      const html_url = `https://${this.login}.github.io/${name.split("/")[1]}/`;
      if (method === "GET") return repo.pages === undefined ? ok(404, { message: "Not Found" }) : ok(200, repo.pages);
      if (method === "POST") {
        repo.pages = { build_type: String(b.build_type), html_url };
        return ok(201, repo.pages);
      }
      if (repo.pages !== undefined) repo.pages.build_type = String(b.build_type);
      return ok(204);
    }
    const env = /^environments\/([^/]+)(\/deployment-branch-policies)?$/.exec(rest);
    if (env !== null) {
      const envName = env[1] ?? "";
      const existing = repo.envs.get(envName);
      if (env[2] === undefined) {
        if (method === "GET")
          return existing === undefined
            ? ok(404, { message: "Not Found" })
            : ok(200, {
                deployment_branch_policy: existing.custom
                  ? { protected_branches: false, custom_branch_policies: true }
                  : null,
              });
        const policy = b.deployment_branch_policy as Record<string, unknown> | undefined;
        repo.envs.set(envName, { custom: policy?.custom_branch_policies === true, policies: existing?.policies ?? [] });
        return ok(200, {});
      }
      if (existing === undefined) return ok(404, { message: "Not Found" });
      if (method === "GET") return ok(200, { branch_policies: existing.policies });
      existing.policies.push({ name: String(b.name), type: String(b.type) });
      return ok(200, {});
    }
    return ok(404, { message: "Not Found" });
  }
}
