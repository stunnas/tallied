// GitHub in memory, for the setup's tests: one account, its repos, and every write made. It answers the requests the
// setup makes the way GitHub's REST API does, as far as the setup reads them: a repo's full_name, owner and default
// branch; a file's content (base64), 404 for an empty repo's root and a missing file; 422 for a file that's already there; Pages' 201 and 204;
// an environment's protection rules; and branch policies that need custom policies on (404 otherwise) and refuse a
// duplicate (303); environment variables (GET 200/404, POST 201, 409 when there) and secrets (GET 200/404, never a
// value); repository variables (GET 200/404, POST 201, 409 when there); and an App manifest conversion (POST 201 with
// the App, its key and secrets, for the code "the-code").
// `fail` makes one request answer with an error instead, for the failure paths.

import { generateKeyPairSync } from "node:crypto";
import { publish } from "@tallied/core";
import { readConfig } from "@tallied/core/read-config";
import { collected } from "@tallied/core/test-data";
import type { LogoIo } from "./app-logo.ts";
import type { Key } from "./app-manifest.ts";
import type { Answer, Api, Method } from "./github.ts";
import type { StartStatus } from "./ui.ts";

export interface FakeEnv {
  custom: boolean;
  policies: { name: string; type: string }[];
  /** Kept as the update sends them, to check fixing the branch limit keeps them. */
  waitTimer?: number;
  reviewers?: { type: string; id: number }[];
  preventSelfReview?: boolean;
  canAdminsBypass?: boolean;
  /** Environment variables by name, and the names of its secrets (GitHub never shows a secret's value). */
  variables?: Map<string, string>;
  secrets?: Set<string>;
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
  /** Repository variables (Actions), by name. */
  variables?: Map<string, string>;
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
  id = 583231;
  type = "User";
  scopes: string | undefined = "gist, read:org, repo, workflow";
  signedIn = true;
  defaultBranch = "main";
  /** The App a manifest conversion answers with; the code it takes is "the-code". */
  readonly madeApp = {
    id: 99,
    slug: "octo-cat-tallied",
    client_id: "Iv23liClientId",
    client_secret: "secret-not-to-keep",
    webhook_secret: null,
    pem: generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs1", format: "pem" })
      .toString(),
    html_url: "https://github.com/apps/octo-cat-tallied",
    owner: { login: "octo-cat", type: "User" },
    permissions: { contents: "read", issues: "read", metadata: "read", pull_requests: "read" } as Record<
      string,
      string
    >,
  };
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
        { login: this.login, id: this.id, type: this.type },
        this.scopes === undefined ? [] : [["x-oauth-scopes", this.scopes]],
      );
    }
    const conversion = /^app-manifests\/([^/]+)\/conversions$/.exec(path);
    if (conversion !== null && method === "POST")
      return conversion[1] === "the-code" ? ok(201, this.madeApp) : ok(404, { message: "Not Found" });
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
      if (method === "GET") {
        const text = repo.files.get(file);
        return text === undefined ? notFound : ok(200, { content: Buffer.from(text).toString("base64") });
      }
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
    if (rest === "actions/variables" || rest.startsWith("actions/variables/")) {
      repo.variables ??= new Map();
      const name = rest.slice("actions/variables/".length);
      if (method === "GET")
        return repo.variables.has(name) ? ok(200, { name, value: repo.variables.get(name) }) : notFound;
      if (repo.variables.has(String(b.name))) return ok(409, { message: "Already exists" });
      repo.variables.set(String(b.name), String(b.value));
      return ok(201, {});
    }
    const stored = /^environments\/([^/]+)\/(variables|secrets)(?:\/([^/]+))?$/.exec(rest);
    if (stored !== null) {
      const environment = repo.envs.get(stored[1] ?? "");
      if (environment === undefined) return notFound;
      environment.variables ??= new Map();
      environment.secrets ??= new Set();
      const name = stored[3];
      if (stored[2] === "secrets")
        return name !== undefined && environment.secrets.has(name) ? ok(200, { name }) : notFound;
      if (method === "GET")
        return name !== undefined && environment.variables.has(name)
          ? ok(200, { name, value: environment.variables.get(name) })
          : notFound;
      if (environment.variables.has(String(b.name))) return ok(409, { message: "Already exists" });
      environment.variables.set(String(b.name), String(b.value));
      return ok(201, {});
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
      if (existing?.variables !== undefined) updated.variables = existing.variables;
      if (existing?.secrets !== undefined) updated.secrets = existing.secrets;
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

/**
 * A terminal that answers from a list (undefined: no terminal). Once the list is used up, a question asked with a
 * signal waits like a person who types nothing, until the signal stops it; one without a signal gets no answer.
 */
export function scriptedAsk(answers: (string | undefined)[]) {
  return (_question: string, signal?: AbortSignal): Promise<string | undefined> => {
    if (answers.length > 0) return Promise.resolve(answers.shift());
    if (signal === undefined) return Promise.resolve(undefined);
    return new Promise((resolve) => signal.addEventListener("abort", () => resolve(undefined), { once: true }));
  };
}

/** The tallied.json a run publishes once everything in this tallied.yml text is approved, as core writes it. */
export function publishedFor(configText: string): string {
  const parsed = readConfig(configText);
  if (!parsed.ok) throw new Error("tallied.yml doesn't read");
  return JSON.stringify(publish(collected([], []), parsed.value));
}

/**
 * Keys from a script, as awaitInstall reads them: "skip" skips, undefined is no terminal, anything else is Enter. Once
 * the script runs out, it waits until its signal stops it, as a terminal nobody types in does.
 */
export function scriptedKey(answers: (string | undefined)[]): Key {
  return (signal) => {
    if (answers.length > 0) {
      const answer = answers.shift();
      return Promise.resolve(answer === undefined ? undefined : answer.trim() === "skip" ? "skip" : "check");
    }
    return new Promise((resolve) => signal.addEventListener("abort", () => resolve(undefined), { once: true }));
  };
}

/** How many status lines are showing: started and not yet stopped. */
export interface Statuses {
  running: number;
}

/**
 * A status line as a log shows it: each new text once, in `lines`, as said outside a terminal. `statuses` counts the
 * ones still showing, so a test can check every status is stopped however the step ended.
 */
export function loggedStatus(lines: string[], statuses: Statuses = { running: 0 }): StartStatus {
  return (text) => {
    let last = text;
    let stopped = false;
    statuses.running++;
    lines.push(text);
    return {
      update: (next) => {
        if (next !== last) lines.push(next);
        last = next;
      },
      stop: () => {
        if (!stopped) statuses.running--;
        stopped = true;
      },
    };
  };
}

/** The Apps' logos in memory: what was saved, under which name, and what was shown; `fails` saves nothing. */
export function fakeLogo(options: { readonly fails?: boolean } = {}) {
  const saved: { name: string; png: Uint8Array }[] = [];
  const revealed: string[] = [];
  const io: LogoIo = {
    saveLogo: async (name, png) => {
      if (options.fails) return { problem: "no space left on device" };
      saved.push({ name, png });
      return { path: `/tmp/tallied-logo-test/${name}` };
    },
    reveal: async (path) => {
      revealed.push(path);
    },
  };
  return { io, saved, revealed };
}
