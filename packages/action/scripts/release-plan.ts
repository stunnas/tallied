// The parts of a release that are worked out rather than done (release.ts does them): the command's arguments, which
// version comes next from the commits since the last tag, the changelog's section for it, whether everything allows a
// release, and the template's pins of the Action. Kept apart and pure so they're tested without git, GitHub or a
// network.

/** A release version, `v` and three numbers. */
export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** The version a release tag names, or undefined for any other tag. */
export function parseTag(tag: string): Version | undefined {
  const match = TAG.exec(tag);
  if (match === null) return undefined;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export const tagOf = (version: Version): string => `v${version.major}.${version.minor}.${version.patch}`;

/** Whether a release is a pre-release on GitHub: everything below 1.0. */
export const isPrerelease = (tag: string): boolean => (parseTag(tag)?.major ?? 0) < 1;

const compare = (a: Version, b: Version) => a.major - b.major || a.minor - b.minor || a.patch - b.patch;

/** The highest release tag among `tags`, or undefined when there's none. */
export function latestTag(tags: readonly string[]): string | undefined {
  let best: { tag: string; version: Version } | undefined;
  for (const tag of tags) {
    const version = parseTag(tag);
    if (version !== undefined && (best === undefined || compare(version, best.version) > 0)) best = { tag, version };
  }
  return best?.tag;
}

/** A Conventional Commits subject's type, and whether it's marked breaking (`feat!:`, `fix(core)!:`). */
const SUBJECT = /^(\w+)(\([^)]*\))?(!)?: /;

/**
 * Scopes whose commits aren't the Action's: the setup command, `create-tallied`, will be released on its own
 * (`create-tallied-v*` tags, which latestTag already skips), so its features and fixes don't make an Action release.
 */
const NOT_THE_ACTION = ["create-tallied"] as const;

/**
 * The version after `current`, from the subjects of the commits since it: a feature (or anything breaking) raises the
 * minor number below 1.0 and the major from 1.0, a fix raises the patch, and nothing else is released, nor a commit
 * scoped to something released on its own (NOT_THE_ACTION). Undefined when no commit is a feature or a fix.
 */
export function nextVersion(current: Version, subjects: readonly string[]): Version | undefined {
  const types = subjects
    .map((subject) => SUBJECT.exec(subject))
    .filter((match) => match !== null)
    .filter((match) => !(NOT_THE_ACTION as readonly string[]).includes((match[2] ?? "").slice(1, -1)));
  const breaking = types.some((match) => match[3] === "!");
  const feature = types.some((match) => match[1] === "feat");
  const fix = types.some((match) => match[1] === "fix");
  if (breaking && current.major >= 1) return { major: current.major + 1, minor: 0, patch: 0 };
  if (breaking || feature) return { major: current.major, minor: current.minor + 1, patch: 0 };
  if (fix) return { major: current.major, minor: current.minor, patch: current.patch + 1 };
  return undefined;
}

/**
 * The changelog's section for `tag`: the lines under its `## v…` heading, up to the next `## ` heading, trimmed.
 * Undefined when there's no such heading, or nothing under it.
 */
export function changelogSection(changelog: string, tag: string): string | undefined {
  const lines = changelog.replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${tag}`);
  if (start === -1) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.trim().startsWith("## "));
  const body = (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
  return body === "" ? undefined : body;
}

/** One `uses: stunnas/tallied@<ref> # v…` in a workflow: what it points at and the version its comment names. */
export interface Pin {
  readonly line: number;
  /** The ref after `@`: a commit's full SHA when it's pinned as it should be, or a tag or branch when it isn't. */
  readonly ref: string;
  readonly tag: string | undefined;
}

/** The template's workflows that pin the Action, in template/.github/workflows/; each pins the same release. */
export const TEMPLATE_WORKFLOWS = ["tallied.yml", "freshness.yml"] as const;

const USES = /uses:\s*["']?stunnas\/tallied@([^\s"'#]+)["']?(?:\s+#\s*(v\S+))?/;
const FULL_SHA = /^[0-9a-f]{40}$/;

/** Every use of the Tallied Action in a workflow's text, however it's pinned, with its line number. */
export function pinsIn(workflow: string): Pin[] {
  return workflow.split("\n").flatMap((text, index) => {
    const match = USES.exec(text);
    return match === null ? [] : [{ line: index + 1, ref: match[1] ?? "", tag: match[2] }];
  });
}

/**
 * What's wrong with a workflow's pins of the Action, if anything: they must name one commit and one version, which is
 * `expected` (the tag and the commit it points to). Empty when they all match.
 */
export function pinProblems(workflow: string, expected: { readonly tag: string; readonly sha: string }): string[] {
  const pins = pinsIn(workflow);
  if (pins.length === 0) return ["no pin of stunnas/tallied"];
  return pins.flatMap((pin) => [
    ...(!FULL_SHA.test(pin.ref)
      ? [`line ${pin.line} uses @${pin.ref}, not a commit's full SHA`]
      : pin.ref === expected.sha
        ? []
        : [`line ${pin.line} pins ${pin.ref.slice(0, 7)}, not ${expected.tag}'s ${expected.sha.slice(0, 7)}`]),
    ...(pin.tag === expected.tag
      ? []
      : [`line ${pin.line}'s comment names ${pin.tag ?? "no version"}, not ${expected.tag}`]),
  ]);
}

/**
 * Every template workflow's pin problems, each named by its file: `read` gives a workflow's text by its name in
 * TEMPLATE_WORKFLOWS. Empty when every pin is on `expected`.
 */
export function templatePinProblems(
  read: (name: string) => string,
  expected: { readonly tag: string; readonly sha: string },
): string[] {
  return TEMPLATE_WORKFLOWS.flatMap((name) => pinProblems(read(name), expected).map((problem) => `${name} ${problem}`));
}

/** What the command was asked: to push or only check, and, for `--page`, the tag whose Release page to make. */
export type Args =
  | { readonly ok: true; readonly push: boolean; readonly page: string | undefined }
  | { readonly ok: false; readonly problem: string };

/**
 * The command's arguments: `--push`, and `--page vX.Y.Z`. Anything else, or `--page` without a release tag after it,
 * is refused, so a forgotten tag never falls through to a full release.
 */
export function parseArgs(argv: readonly string[]): Args {
  let push = false;
  let page: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--push") push = true;
    else if (arg === "--page") {
      const tag = argv[i + 1];
      if (tag === undefined || parseTag(tag) === undefined) {
        return { ok: false, problem: "--page needs a release tag after it, such as --page v0.5.4" };
      }
      page = tag;
      i++;
    } else return { ok: false, problem: `unknown argument ${arg}: use --push and --page vX.Y.Z` };
  }
  return { ok: true, push, page };
}

/** What a release checks before it tags, gathered by release.ts from git and GitHub. */
export interface ReleaseState {
  readonly branch: string;
  readonly dirty: boolean;
  readonly head: string;
  readonly originHead: string;
  readonly tag: string;
  /** Whether the tag already exists on GitHub. */
  readonly tagExists: boolean;
  /**
   * A tag of that name on this machine, if there is one (localTagOf): left by a --push whose push failed. An annotated
   * tag on `head` is pushed as it is; anything else is in the way.
   */
  readonly localTag: LocalTag | undefined;
  readonly notes: string | undefined;
  /** The latest CI run of a push to main on this commit, or undefined when there's none. */
  readonly ci: CiRun | undefined;
}

/** Every reason not to release now; empty when a release may go ahead. */
export function releaseProblems(state: ReleaseState): string[] {
  const { ci } = state;
  return [
    ...(state.branch === "main" ? [] : [`this is ${state.branch || "a detached HEAD"}, not main`]),
    ...(state.dirty ? ["the working tree has changes"] : []),
    ...(state.head === state.originHead ? [] : ["main isn't the same commit as GitHub's main"]),
    ...(state.notes === undefined ? [`CHANGELOG.md has no section for ${state.tag}`] : []),
    ...(state.tagExists ? [`${state.tag} already exists on GitHub`] : []),
    ...(state.localTag === undefined || (state.localTag.kind === "annotated" && state.localTag.commit === state.head)
      ? []
      : [
          `a ${state.tag} on this machine is ${state.localTag.kind === "other" ? "a tag that isn't on a commit" : `${state.localTag.kind === "annotated" ? "an annotated" : "a lightweight"} tag on ${state.localTag.commit.slice(0, 7)}`}, not an annotated tag on ${state.head.slice(0, 7)}: remove it with git tag -d ${state.tag}`,
        ]),
    ...(ci === undefined
      ? [`CI hasn't run on ${state.head.slice(0, 7)}'s push to main`]
      : ci.status === "completed" && ci.conclusion === "success"
        ? []
        : [`${`CI on ${state.head.slice(0, 7)} is ${ci.status} ${ci.conclusion}`.trimEnd()}, not a pass`]),
  ];
}

/** The release tags in `git ls-remote --tags --refs` output: what GitHub has, not what this machine has. */
export function remoteTags(lsRemote: string): string[] {
  return lsRemote
    .split("\n")
    .map((line) => line.split("\t")[1] ?? "")
    .filter((ref) => ref.startsWith("refs/tags/"))
    .map((ref) => ref.slice("refs/tags/".length))
    .filter((tag) => parseTag(tag) !== undefined);
}

/** A CI run: its status, its conclusion (empty while it runs) and its page. */
export interface CiRun {
  readonly status: string;
  readonly conclusion: string;
  readonly url: string;
}

/**
 * The CI run in `gh run list --json status,conclusion,url --jq '.[0] // empty'` output, or undefined when there's none
 * (an empty answer, `null`, or anything not shaped like a run).
 */
export function ciRunOf(text: string): CiRun | undefined {
  if (text.trim() === "") return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { status, conclusion, url } = value as Record<string, unknown>;
  return typeof status === "string" &&
    (typeof conclusion === "string" || conclusion === null) &&
    typeof url === "string"
    ? { status, conclusion: conclusion ?? "", url }
    : undefined;
}

/** A tag on this machine: annotated (on a commit), lightweight, or another kind; and the commit it ends at, if any. */
export interface LocalTag {
  readonly kind: "annotated" | "lightweight" | "other";
  readonly commit: string;
}

/** The format localTagOf reads, for `git for-each-ref --format=…`. */
export const LOCAL_TAG_FORMAT = "%(objecttype) %(objectname) %(*objecttype) %(*objectname)";

/**
 * A tag from `git for-each-ref` with LOCAL_TAG_FORMAT: an annotated tag reads `tag <its sha> commit <commit>`, a
 * lightweight one `commit <commit>`, and a tag of a tag `tag <its sha> tag <sha>`; no output means no such tag.
 */
export function localTagOf(text: string): LocalTag | undefined {
  const [type = "", sha = "", peeledType = "", peeled = ""] = text.trim().split(/\s+/);
  if (type === "") return undefined;
  if (type === "commit") return { kind: "lightweight", commit: sha };
  if (type === "tag" && peeledType === "commit") return { kind: "annotated", commit: peeled };
  return { kind: "other", commit: "" };
}

/** Whether a tag has a Release page, from `gh release view`: only gh's own "release not found" means it hasn't. */
export function pageState(exitCode: number, stderr: string): "exists" | "missing" | "unknown" {
  if (exitCode === 0) return "exists";
  return /release not found/i.test(stderr) ? "missing" : "unknown";
}

/** A git object as GitHub's API gives it in a ref or a tag: `{ object: { type, sha } }`. */
export const objectOf = (json: string): { type: string; sha: string } | undefined => {
  try {
    const object = (JSON.parse(json) as { object?: { type?: unknown; sha?: unknown } }).object;
    return typeof object?.type === "string" && typeof object.sha === "string"
      ? { type: object.type, sha: object.sha }
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * What GitHub says a release tag is, from its ref (`git/ref/tags/<tag>`) and, for an annotated tag, its tag object
 * (`git/tags/<sha>`): ok only for an annotated tag on `head`, the evidence a same-day pin needs. The line says what
 * it is either way.
 */
export function tagEvidence(
  tag: string,
  refJson: string,
  tagJson: string | undefined,
  head: string,
): { readonly ok: boolean; readonly line: string } {
  const ref = objectOf(refJson);
  if (ref === undefined) return { ok: false, line: `GitHub gave no ${tag}` };
  if (ref.type !== "tag") {
    return {
      ok: false,
      line: `On GitHub, ${tag} is a lightweight tag on ${ref.sha.slice(0, 7)}, not an annotated one`,
    };
  }
  const target = tagJson === undefined ? undefined : objectOf(tagJson);
  const ok = target?.type === "commit" && target.sha === head;
  const on = target === undefined ? "nothing GitHub would show" : `${target.type} ${target.sha.slice(0, 7)}`;
  return {
    ok,
    line: ok
      ? `On GitHub, ${tag} is an annotated tag ${ref.sha.slice(0, 8)} on commit ${head}`
      : `On GitHub, ${tag} is an annotated tag ${ref.sha.slice(0, 8)} on ${on}, not the released commit ${head.slice(0, 7)}`,
  };
}

/** The id of the ruleset named "release tags", from `gh api repos/<repo>/rulesets`, if there is one. */
export function releaseTagsRuleset(listJson: string): number | undefined {
  try {
    const list = JSON.parse(listJson) as { id?: unknown; name?: unknown }[];
    const found = Array.isArray(list) ? list.find((ruleset) => ruleset.name === "release tags") : undefined;
    return typeof found?.id === "number" ? found.id : undefined;
  } catch {
    return undefined;
  }
}

/** One line on a ruleset, from `gh api repos/<repo>/rulesets/<id>`: what it covers, blocks and lets through. */
export function rulesetSummary(json: string): string {
  const parsed = JSON.parse(json) as Record<string, unknown> | null;
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof parsed.id !== "number" ||
    typeof parsed.name !== "string" ||
    typeof parsed.enforcement !== "string"
  ) {
    throw new Error("GitHub's answer isn't a ruleset");
  }
  const ruleset = parsed as unknown as {
    id: number;
    name: string;
    enforcement: string;
    conditions?: { ref_name?: { include?: string[]; exclude?: string[] } };
    rules?: { type: string }[];
    bypass_actors?: { actor_type: string; actor_id: number | null }[];
  };
  const refs = ruleset.conditions?.ref_name;
  const bypass = (ruleset.bypass_actors ?? []).map((actor) => `${actor.actor_type} ${actor.actor_id ?? ""}`.trim());
  return [
    `Ruleset ${ruleset.id} "${ruleset.name}": ${ruleset.enforcement}`,
    `include ${(refs?.include ?? []).join(", ") || "nothing"}, exclude ${(refs?.exclude ?? []).join(", ") || "nothing"}`,
    `rules ${(ruleset.rules ?? []).map((rule) => rule.type).join(", ") || "none"}`,
    `bypass ${bypass.join(", ") || "nobody"}`,
  ].join("; ");
}
