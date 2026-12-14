// The setup's steps, in order. Each looks at what GitHub already has first and does only what's missing, so running the
// command again finishes a setup that stopped and changes nothing that's done. A file that already exists is never
// overwritten, and a repo that exists but isn't a Tallied repo is refused rather than written into.
//
// The steps reach GitHub only through an Api (github.ts), so the tests stand in for GitHub with a fake one.

import { type Answer, type Api, field, reason } from "./github.ts";
import { CONFIG_PATH, configFor, readmeFor, TEMPLATE, type TemplateFile } from "./template.ts";

/** The environments a Tallied repo needs, each limited to the default branch: Pages', and the one holding the key. */
export const ENVIRONMENTS = ["github-pages", "tallied-sources"] as const;

export interface Setup {
  readonly api: Api;
  /** The new repo's name, such as `stats`. */
  readonly name: string;
  /** An IANA time zone, written into tallied.yml when the command creates it. */
  readonly timezone: string;
  /** Writes one line of progress for the person running the command. */
  readonly say: (line: string) => void;
}

export interface Done {
  readonly repo: string;
  readonly site: string;
}

/** Thrown for a problem the person has to fix; the message says how. */
export class SetupError extends Error {}

export async function setUp(setup: Setup): Promise<Done> {
  const owner = await account(setup);
  const repo = `${owner}/${setup.name}`;
  await repository(setup, repo);
  for (const file of TEMPLATE) {
    await addFile(
      setup,
      repo,
      file.path === CONFIG_PATH ? { ...file, text: configFor(file.text, setup.timezone) } : file,
    );
  }
  const site = await pages(setup, repo);
  const branch = await defaultBranch(setup, repo);
  for (const name of ENVIRONMENTS) await environment(setup, repo, name, branch);
  await addFile(setup, repo, readmeFor(owner, site));
  return { repo, site };
}

/** The signed-in account's login, refusing an organization and a gh token without the scopes this needs. */
async function account({ api, say }: Setup): Promise<string> {
  const user = await api("GET", "user");
  if (user.status === 401) throw new SetupError("gh isn't signed in. Run `gh auth login`, then run this again.");
  if (user.status !== 200) throw new SetupError(`GitHub didn't say who's signed in (${reason(user)}).`);
  const login = field(user.body, "login");
  if (typeof login !== "string" || login === "") throw new SetupError("GitHub didn't say who's signed in.");
  if (field(user.body, "type") !== "User")
    throw new SetupError(`${login} isn't a personal account: Tallied's repo must be owned by a person.`);
  // A classic gh login lists its scopes; workflow files can only be added with `workflow`. Other tokens list none, and
  // GitHub refuses the write instead, which addFile reports.
  const scopes = user.headers.get("x-oauth-scopes");
  if (scopes !== undefined) {
    const have = new Set(scopes.split(",").map((scope) => scope.trim()));
    const missing = ["repo", "workflow"].filter((scope) => !have.has(scope));
    if (missing.length > 0)
      throw new SetupError(
        `gh's login is missing the ${missing.join(" and ")} scope. Run \`gh auth refresh -s ${missing.join(",")}\`, then run this again.`,
      );
  }
  say(`Signed in to GitHub as ${login}.`);
  return login;
}

/** Creates the public repo, or checks an existing one is this setup's: a Tallied repo, or still empty. */
async function repository({ api, say }: Setup, repo: string): Promise<void> {
  const found = await api("GET", `repos/${repo}`);
  if (found.status === 404) {
    const name = repo.split("/")[1];
    const made = await api("POST", "user/repos", {
      name,
      description: "My Tallied stats",
      private: false,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
    });
    if (made.status !== 201) throw new SetupError(`GitHub didn't create ${repo} (${reason(made)}).`);
    say(`Created ${repo} (public).`);
    return;
  }
  if (found.status !== 200) throw new SetupError(`GitHub didn't say whether ${repo} exists (${reason(found)}).`);
  if (field(found.body, "archived") === true)
    throw new SetupError(`${repo} is archived: unarchive it, or pick another name.`);
  const config = await api("GET", `repos/${repo}/contents/${CONFIG_PATH}`);
  if (config.status === 200) {
    say(`${repo} already exists and has a tallied.yml: finishing its setup.`);
    return;
  }
  if (!isEmpty(await api("GET", `repos/${repo}/contents/`)))
    throw new SetupError(`${repo} already exists and isn't a Tallied repo. Pick another name, or set it up by hand.`);
  say(`${repo} already exists and is empty: setting it up.`);
}

/** Whether a contents listing of a repo's root says it has no files. */
function isEmpty(root: Answer): boolean {
  return root.status === 404 || (root.status === 200 && Array.isArray(root.body) && root.body.length === 0);
}

/** Adds a file in its own commit, unless the repo already has a file at that path. */
async function addFile({ api, say }: Setup, repo: string, file: TemplateFile): Promise<void> {
  const found = await api("GET", `repos/${repo}/contents/${file.path}`);
  if (found.status === 200) {
    say(`${file.path} is already there: kept as it is.`);
    return;
  }
  if (found.status !== 404) throw new SetupError(`GitHub didn't say whether ${file.path} exists (${reason(found)}).`);
  const put = await api("PUT", `repos/${repo}/contents/${file.path}`, {
    message: `chore: add ${file.path}`,
    content: Buffer.from(file.text).toString("base64"),
  });
  if (put.status === 403 || put.status === 404) {
    const workflow = file.path.startsWith(".github/workflows/");
    throw new SetupError(
      workflow
        ? `GitHub refused adding ${file.path}: gh's login needs the workflow scope. Run \`gh auth refresh -s workflow\`, then run this again.`
        : `GitHub refused adding ${file.path} (${reason(put)}).`,
    );
  }
  if (put.status !== 201) throw new SetupError(`GitHub didn't add ${file.path} (${reason(put)}).`);
  say(`Added ${file.path}.`);
}

/** Turns on Pages, published by workflow, and returns the site's address, which must be HTTPS. */
async function pages({ api, say }: Setup, repo: string): Promise<string> {
  let site = await api("GET", `repos/${repo}/pages`);
  if (site.status === 404) {
    const made = await api("POST", `repos/${repo}/pages`, { build_type: "workflow" });
    if (made.status !== 201) throw new SetupError(`GitHub didn't turn on Pages for ${repo} (${reason(made)}).`);
    say("Turned on GitHub Pages, published by the workflow.");
    site = made;
  } else if (site.status === 200) {
    if (field(site.body, "build_type") !== "workflow") {
      const changed = await api("PUT", `repos/${repo}/pages`, { build_type: "workflow" });
      if (changed.status !== 204)
        throw new SetupError(`GitHub didn't switch Pages to the workflow (${reason(changed)}).`);
      say("Switched GitHub Pages to publish from the workflow.");
    } else say("GitHub Pages is already on.");
  } else throw new SetupError(`GitHub didn't say whether Pages is on (${reason(site)}).`);
  const address = field(site.body, "html_url");
  if (typeof address !== "string" || !address.startsWith("https://"))
    throw new SetupError(
      "The Pages site has no HTTPS address: turn on Enforce HTTPS in Settings → Pages, then run this again.",
    );
  return address.endsWith("/") ? address : `${address}/`;
}

async function defaultBranch({ api }: Setup, repo: string): Promise<string> {
  const found = await api("GET", `repos/${repo}`);
  const branch = field(found.body, "default_branch");
  if (found.status !== 200 || typeof branch !== "string" || branch === "")
    throw new SetupError(`GitHub didn't say ${repo}'s default branch (${reason(found)}).`);
  return branch;
}

/**
 * Makes an environment, or fixes one, so that only the default branch can deploy to it: custom branch policies with a
 * policy for that branch. Policies for other branches are left for the person to see; the step says so.
 */
async function environment({ api, say }: Setup, repo: string, name: string, branch: string): Promise<void> {
  const path = `repos/${repo}/environments/${name}`;
  const found = await api("GET", path);
  if (found.status !== 200 && found.status !== 404)
    throw new SetupError(`GitHub didn't say whether the ${name} environment exists (${reason(found)}).`);
  const policy = field(found.body, "deployment_branch_policy");
  const limited = found.status === 200 && field(policy, "custom_branch_policies") === true;
  if (!limited) {
    const put = await api("PUT", path, {
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    });
    if (put.status !== 200) throw new SetupError(`GitHub didn't set up the ${name} environment (${reason(put)}).`);
  }
  const listed = await api("GET", `${path}/deployment-branch-policies`);
  if (listed.status !== 200) throw new SetupError(`GitHub didn't list ${name}'s branch limits (${reason(listed)}).`);
  const policies = field(listed.body, "branch_policies");
  const names = Array.isArray(policies)
    ? policies.filter((p) => field(p, "type") !== "tag").map((p) => String(field(p, "name")))
    : [];
  if (!names.includes(branch)) {
    const added = await api("POST", `${path}/deployment-branch-policies`, { name: branch, type: "branch" });
    if (added.status !== 200 && added.status !== 201)
      throw new SetupError(`GitHub didn't limit ${name} to ${branch} (${reason(added)}).`);
  }
  const others = names.filter((other) => other !== branch);
  if (limited && names.includes(branch) && others.length === 0)
    say(`The ${name} environment is already limited to ${branch}.`);
  else say(`The ${name} environment is limited to ${branch}.`);
  if (others.length > 0)
    say(
      `  It also allows ${others.join(", ")}: remove ${others.length === 1 ? "it" : "them"} in Settings → Environments → ${name} unless you meant it.`,
    );
}
