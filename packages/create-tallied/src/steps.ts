// The setup's steps, in order. Each looks at what GitHub already has first and does only what's missing, so running the
// command again finishes a setup that stopped and changes nothing that's done. A file that already exists is never
// overwritten, and a repo that exists but isn't a Tallied repo is refused rather than written into. tallied.yml is added
// first, since it's what marks a repo as Tallied's: a setup that stops after it is picked up again; one that stops
// before it has added no files, so a rerun takes the empty repo.
//
// The steps reach GitHub only through an Api (github.ts), so the tests stand in for GitHub with a fake one.

import { NO_HTTPS_SITE_SENTENCE, pagesSite } from "@tallied/core/pages-site";
import { SetupError } from "./errors.ts";
import { type FirstRunIo, type FirstRunState, firstRun } from "./first-run.ts";
import { type Answer, type Api, field, GH_NOT_SIGNED_IN, NoAnswer, reason, TIMED_OUT } from "./github.ts";
import { KEY_ENVIRONMENT, type RunAppIo, type RunAppState, runApp } from "./run-app.ts";
import { type SignInIo, type SignInState, signIn } from "./sign-in.ts";
import { CONFIG_PATH, configFor, readmeFor, TEMPLATE, type TemplateFile } from "./template.ts";
import type { Say } from "./ui.ts";

/**
 * The environments a Tallied repo needs, Pages' and the one holding the key: each one the default branch may deploy to,
 * and limited to it when the command makes it.
 */
export const ENVIRONMENTS = ["github-pages", KEY_ENVIRONMENT] as const;

/** The setup's parts, as their headings show them. */
export const STEPS = ["[1/4] Your repo", "[2/4] The run App", "[3/4] Sign-in", "[4/4] The first run"] as const;

export interface Setup {
  readonly api: Api;
  /** The new repo's name, such as `stats`. */
  readonly name: string;
  /** An IANA time zone, written into tallied.yml when the command creates it. */
  readonly timezone: string;
  /** Writes one line of progress for the person running the command. */
  readonly say: Say;
  /** What creating the run App needs beyond the API: the browser, the local page, gh's secrets. Left out, it's skipped. */
  readonly runApp?: Omit<RunAppIo, "api" | "say">;
  /** What setting up sign-in needs beyond the API: Cloudflare, the browser, the local page. Left out, it's skipped. */
  readonly signIn?: Omit<SignInIo, "api" | "say">;
  /** What the first run needs beyond the API: the terminal, a wait and the site. Left out, it's left for by hand. */
  readonly firstRun?: Omit<FirstRunIo, "api" | "say">;
}

export interface Done {
  readonly repo: string;
  readonly site: string;
  /** How the run App step ended, or `left` when this run didn't do it (no browser pieces given). */
  readonly runApp: RunAppState | "left";
  /** How the sign-in step ended, or `left` when this run didn't do it. */
  readonly signIn: SignInState | "left";
  /** How the first run ended, or `left` when this run didn't do it (no run App made, or no pieces given). */
  readonly firstRun: FirstRunState | "left";
}

export async function setUp(setup: Setup): Promise<Done> {
  try {
    const owner = await account(setup);
    const repo = `${owner}/${setup.name}`;
    setup.say(STEPS[0], "step");
    const branch = await repository(setup, repo);
    for (const file of TEMPLATE) {
      const text = file.path === CONFIG_PATH ? configFor(file.text, setup.timezone) : file.text;
      await addFile(setup, repo, { path: file.path, text });
    }
    const site = await pages(setup, repo);
    for (const name of ENVIRONMENTS) await environment(setup, repo, name, branch);
    await addFile(setup, repo, readmeFor(owner, site));
    setup.say(STEPS[1], "step");
    const made =
      setup.runApp === undefined
        ? "left"
        : await runApp({ ...setup.runApp, api: setup.api, say: setup.say }, owner, repo);
    if (made === "left") setup.say("Left for by hand: see the setup guide at the end.", "note");
    setup.say(STEPS[2], "step");
    const signedIn =
      setup.signIn === undefined
        ? "left"
        : await signIn({ ...setup.signIn, api: setup.api, say: setup.say }, owner, repo, site);
    // The run reads through the run App, so it's started only once the App's key is stored.
    if (signedIn === "left") setup.say("Left for later.", "note");
    setup.say(STEPS[3], "step");
    const ran =
      setup.firstRun === undefined || (made !== "installed" && made !== "stored")
        ? "left"
        : await firstRun({ ...setup.firstRun, api: setup.api, say: setup.say }, owner, repo, site, branch);
    if (ran === "left") setup.say("Left for by hand: see the setup guide at the end.", "note");
    return { repo, site, runApp: made, signIn: signedIn, firstRun: ran };
  } catch (error) {
    if (!(error instanceof NoAnswer)) throw error;
    throw new SetupError(
      error.exitCode === GH_NOT_SIGNED_IN
        ? "gh isn't signed in. Run `gh auth login`, then run this again."
        : error.exitCode === TIMED_OUT
          ? "gh didn't get an answer from GitHub in time. Check your connection, then run this again."
          : `gh couldn't reach GitHub (exit ${error.exitCode}). Check \`gh auth status\` and your connection, then run this again.`,
    );
  }
}

/** The signed-in account's login, refusing an organization and a gh login without the scopes this needs. */
async function account({ api, say }: Setup): Promise<string> {
  const user = await api("GET", "user");
  if (user.status === 401) throw new SetupError("gh's login was refused. Run `gh auth login`, then run this again.");
  if (user.status !== 200) throw new SetupError(`GitHub didn't say who's signed in (${reason(user)}).`);
  const login = field(user.body, "login");
  if (typeof login !== "string" || login === "") throw new SetupError("GitHub didn't say who's signed in.");
  if (field(user.body, "type") !== "User")
    throw new SetupError(`${login} isn't a personal account: Tallied's repo must be owned by a person.`, false);
  // A classic gh login lists its scopes; workflow files can only be added with `workflow`, and a public repo made with
  // `repo` or `public_repo`. Other tokens list none (no header, or an empty one), and GitHub refuses a write they
  // can't make instead, which addFile reports.
  const listed = (user.headers.get("x-oauth-scopes") ?? "").trim();
  if (listed !== "") {
    const have = new Set(listed.split(",").map((scope) => scope.trim()));
    const missing = [
      ...(have.has("repo") || have.has("public_repo") ? [] : ["repo"]),
      ...(have.has("workflow") ? [] : ["workflow"]),
    ];
    if (missing.length > 0)
      throw new SetupError(
        `gh's login is missing the ${missing.join(" and ")} scope. Run \`gh auth refresh -s ${missing.join(",")}\`, then run this again.`,
      );
  }
  say(`Signed in to GitHub as ${login}.`, "ok");
  return login;
}

/**
 * Creates the public repo, or checks an existing one is this setup's: owned by the signed-in person under this name (not
 * one GitHub followed a rename or transfer to), and a Tallied repo or still empty. Returns its default branch.
 */
async function repository({ api, say }: Setup, repo: string): Promise<string> {
  const found = await api("GET", `repos/${repo}`);
  if (found.status === 404) {
    const made = await api("POST", "user/repos", {
      name: repo.split("/")[1],
      description: "My Tallied stats",
      private: false,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
    });
    if (made.status !== 201) throw new SetupError(`GitHub didn't create ${repo} (${reason(made)}).`);
    say(`Created ${repo} (public).`, "ok");
    return branchOf(made, repo);
  }
  if (found.status !== 200) throw new SetupError(`GitHub didn't say whether ${repo} exists (${reason(found)}).`);
  const fullName = field(found.body, "full_name");
  if (typeof fullName !== "string" || fullName.toLowerCase() !== repo.toLowerCase())
    throw new SetupError(
      `${repo} now points to ${typeof fullName === "string" ? fullName : "another repo"}: it was renamed or moved. Pick another name.`,
      false,
    );
  if (field(field(found.body, "owner"), "type") !== "User")
    throw new SetupError(`${repo} isn't owned by a person: Tallied's repo must be.`, false);
  if (field(found.body, "archived") === true)
    throw new SetupError(`${repo} is archived: unarchive it, or pick another name.`, false);
  const visibility = field(found.body, "private") === true ? "private" : "public";
  const config = await api("GET", `repos/${repo}/contents/${CONFIG_PATH}`);
  if (config.status === 200) {
    say(`${repo} (${visibility}) already exists and has a tallied.yml: finishing its setup.`, "ok");
    return branchOf(found, repo);
  }
  if (config.status !== 404)
    throw new SetupError(`GitHub didn't say whether ${repo} has a tallied.yml (${reason(config)}).`);
  if (!isEmpty(await api("GET", `repos/${repo}/contents/`), repo))
    throw new SetupError(
      `${repo} already exists and isn't a Tallied repo. Pick another name, or set it up by hand.`,
      false,
    );
  say(`${repo} (${visibility}) already exists and is empty: setting it up.`, "ok");
  return branchOf(found, repo);
}

function branchOf(answer: Answer, repo: string): string {
  const branch = field(answer.body, "default_branch");
  if (typeof branch !== "string" || branch === "") throw new SetupError(`GitHub didn't say ${repo}'s default branch.`);
  return branch;
}

/** Whether a listing of a repo's root says it has no files: GitHub answers 404 for an empty repo. */
function isEmpty(root: Answer, repo: string): boolean {
  if (root.status === 404) return true;
  if (root.status !== 200) throw new SetupError(`GitHub didn't say whether ${repo} has files (${reason(root)}).`);
  return Array.isArray(root.body) && root.body.length === 0;
}

/** Adds a file in its own commit, unless the repo already has a file at that path. */
async function addFile({ api, say }: Setup, repo: string, file: TemplateFile): Promise<void> {
  const found = await api("GET", `repos/${repo}/contents/${file.path}`);
  if (found.status === 200) {
    say(`${file.path} is already there: kept as it is.`, "ok");
    return;
  }
  if (found.status !== 404) throw new SetupError(`GitHub didn't say whether ${file.path} exists (${reason(found)}).`);
  const put = await api("PUT", `repos/${repo}/contents/${file.path}`, {
    message: `chore: add ${file.path}`,
    content: Buffer.from(file.text).toString("base64"),
  });
  if (put.status === 201) {
    say(`Added ${file.path}.`, "ok");
    return;
  }
  if ((put.status === 403 || put.status === 404) && file.path.startsWith(".github/workflows/"))
    throw new SetupError(
      `GitHub refused adding ${file.path}: gh's login needs the workflow scope. Run \`gh auth refresh -s workflow\`, then run this again.`,
    );
  throw new SetupError(`GitHub didn't add ${file.path} (${reason(put)}).`);
}

/** Turns on Pages, published by workflow, and returns the site's address, which must be HTTPS. */
async function pages({ api, say }: Setup, repo: string): Promise<string> {
  let site = await api("GET", `repos/${repo}/pages`);
  if (site.status === 404) {
    site = await api("POST", `repos/${repo}/pages`, { build_type: "workflow" });
    if (site.status !== 201) throw new SetupError(`GitHub didn't turn on Pages for ${repo} (${reason(site)}).`);
    say("Turned on GitHub Pages, published by the workflow.", "ok");
  } else if (site.status === 200) {
    if (field(site.body, "build_type") !== "workflow") {
      const changed = await api("PUT", `repos/${repo}/pages`, { build_type: "workflow" });
      if (changed.status !== 204)
        throw new SetupError(`GitHub didn't switch Pages to the workflow (${reason(changed)}).`);
      say("Switched GitHub Pages to publish from the workflow.", "ok");
    } else say("GitHub Pages is already on.", "ok");
  } else throw new SetupError(`GitHub didn't say whether Pages is on (${reason(site)}).`);
  const address = pagesSite(site.body);
  if (address === undefined) throw new SetupError(`${NO_HTTPS_SITE_SENTENCE}, then run this again.`);
  return address.href;
}

/** The most branch and tag limits one listing asks for; more than this is refused rather than read in part. */
const POLICY_PAGE = 100;

/**
 * Makes an environment, or fixes one, so that the default branch may deploy to it and nothing else is added: custom
 * branch policies with a policy for that branch. Fixing an existing environment keeps its reviewers, wait timer and
 * self-review rule and admin bypass. Other branch or tag policies it finds are left for the person, and named, since they also may deploy.
 */
async function environment({ api, say }: Setup, repo: string, name: string, branch: string): Promise<void> {
  const path = `repos/${repo}/environments/${name}`;
  const found = await api("GET", path);
  if (found.status !== 200 && found.status !== 404)
    throw new SetupError(`GitHub didn't say whether the ${name} environment exists (${reason(found)}).`);
  const limited =
    found.status === 200 && field(field(found.body, "deployment_branch_policy"), "custom_branch_policies") === true;
  if (!limited) {
    const put = await api("PUT", path, {
      ...(found.status === 200 ? protections(found.body) : {}),
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    });
    if (put.status !== 200) throw new SetupError(`GitHub didn't set up the ${name} environment (${reason(put)}).`);
  }
  const listed = await api("GET", `${path}/deployment-branch-policies?per_page=${POLICY_PAGE}`);
  if (listed.status !== 200) throw new SetupError(`GitHub didn't list ${name}'s branch limits (${reason(listed)}).`);
  const raw = field(listed.body, "branch_policies");
  const policies = (Array.isArray(raw) ? raw : []).map((p) => ({
    name: String(field(p, "name")),
    tag: field(p, "type") === "tag",
  }));
  const total = field(listed.body, "total_count");
  if (typeof total === "number" && total > policies.length)
    throw new SetupError(
      `The ${name} environment has more than ${POLICY_PAGE} branch and tag limits: check them in Settings → Environments.`,
    );
  const hasBranch = policies.some((p) => !p.tag && p.name === branch);
  if (!hasBranch) {
    const added = await api("POST", `${path}/deployment-branch-policies`, { name: branch, type: "branch" });
    if (added.status !== 200) throw new SetupError(`GitHub didn't let ${branch} deploy to ${name} (${reason(added)}).`);
  }
  const others = policies.filter((p) => p.tag || p.name !== branch).map((p) => (p.tag ? `tag ${p.name}` : p.name));
  if (others.length === 0)
    say(`The ${name} environment ${limited && hasBranch ? "is already" : "is now"} limited to ${branch}.`, "ok");
  else
    say(
      `The ${name} environment lets ${branch} deploy, and also ${others.join(", ")}: remove ${others.length === 1 ? "that" : "those"} in Settings → Environments → ${name} unless you meant it.`,
      "warn",
    );
}

/** An environment's protections as the update takes them, so fixing its branch limit doesn't drop them. */
function protections(environment: unknown): Record<string, unknown> {
  const rules = field(environment, "protection_rules");
  const kept: Record<string, unknown> = {};
  // GitHub sets admin bypass back to on when an update leaves it out.
  const bypass = field(environment, "can_admins_bypass");
  if (typeof bypass === "boolean") kept.can_admins_bypass = bypass;
  for (const rule of Array.isArray(rules) ? rules : []) {
    const type = field(rule, "type");
    if (type === "wait_timer") kept.wait_timer = field(rule, "wait_timer");
    if (type === "required_reviewers") {
      kept.prevent_self_review = field(rule, "prevent_self_review") === true;
      const reviewers = field(rule, "reviewers");
      kept.reviewers = (Array.isArray(reviewers) ? reviewers : []).map((r) => ({
        type: field(r, "type"),
        id: field(field(r, "reviewer"), "id"),
      }));
    }
  }
  return kept;
}
