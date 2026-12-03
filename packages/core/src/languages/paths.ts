// Which changed files don't count toward a user's lines: vendored code, generated files and lockfiles. GitHub's
// language bar leaves the same files out.
//
// - Vendored: the path patterns in Linguist's lib/linguist/vendor.yml, extracted into linguist-languages.json at the
//   pinned release (extract-linguist.ts).
// - Generated: the checks in Linguist's lib/linguist/generated.rb that look at the path alone, copied by hand from the
//   pinned release, one regular expression per Ruby method, named after it. The checks that read a file's contents
//   (minified files, source maps by content, protocol buffers and the like) are left out: the git half doesn't read
//   file contents. Re-check this list when the pinned release changes.
// - Lockfiles: package managers' lockfiles that generated.rb doesn't list, added by Tallied.

import linguist from "./linguist-languages.json" with { type: "json" };

export type SkippedPath = "vendored" | "generated" | "lockfile";

const VENDORED: readonly RegExp[] = linguist.vendored.map((pattern) => new RegExp(pattern));

/** generated.rb's path-only checks at the pinned release, by method name. */
export const GENERATED: Readonly<Record<string, RegExp>> = {
  xcode_file: /\.(nib|xcworkspacedata|xcuserstate)$/,
  intellij_file: /(?:^|\/)\.idea\//,
  cocoapods: /(^Pods|\/Pods)\//,
  carthage_build: /(^|\/)Carthage\/Build\//,
  composer_lock: /composer\.lock/,
  cargo_lock: /Cargo\.lock/,
  cargo_orig: /Cargo\.toml\.orig/,
  deno_lock: /deno\.lock/,
  flake_lock: /(^|\/)flake\.lock$/,
  bazel_lock: /(^|\/)MODULE\.bazel\.lock$/,
  node_modules: /node_modules\//,
  go_vendor: /vendor\/((?!-)[-0-9A-Za-z]+(?<!-)\.)+(com|edu|gov|in|me|net|org|fm|io)/,
  go_lock: /(Gopkg|glide)\.lock/,
  package_resolved: /Package\.resolved/,
  poetry_lock: /poetry\.lock/,
  pdm_lock: /pdm\.lock/,
  uv_lock: /uv\.lock/,
  pixi_lock: /pixi\.lock/,
  esy_lock: /(^|\/)(\w+\.)?esy.lock$/,
  npm_shrinkwrap_or_package_lock: /npm-shrinkwrap\.json|package-lock\.json/,
  pnpm_lock: /pnpm-lock\.yaml/,
  bun_lock: /(?:^|\/)bun\.lockb?$/,
  terraform_lock: /(?:^|\/)\.terraform\.lock\.hcl$/,
  generated_yarn_plugnplay: /(^|\/)\.pnp\..*$/,
  godeps: /Godeps\//,
  htmlcov: /(?:^|\/)htmlcov\//,
  source_map: /(\.css|\.js)\.map$/i,
  pipenv_lock: /Pipfile\.lock/,
  gradle_wrapper: /(?:^|\/)gradlew(?:\.bat)?$/i,
  maven_wrapper: /(?:^|\/)mvnw(?:\.cmd)?$/i,
  mise_lock: /(?:^|\/)mise(?:\.[^/]+)?\.lock$/,
  secrets_baseline: /(?:^|\/)\.secrets\.baseline$/,
  julia_manifest: /(?:^|\/)(Julia)?Manifest(-v\d+\.\d+)?\.toml$/,
};

/** Lockfiles generated.rb doesn't list, by the file name each package manager writes. */
export const LOCKFILES: readonly string[] = [
  "yarn.lock",
  "Gemfile.lock",
  "mix.lock",
  "pubspec.lock",
  "packages.lock.json",
  "go.sum",
  "gradle.lockfile",
  "Podfile.lock",
  "shard.lock",
];

const LOCKFILE_NAMES: ReadonlySet<string> = new Set(LOCKFILES);

/** Why a changed file doesn't count toward lines, or undefined when it counts. */
export function skippedPath(path: string): SkippedPath | undefined {
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (LOCKFILE_NAMES.has(base)) return "lockfile";
  if (Object.values(GENERATED).some((pattern) => pattern.test(path))) return "generated";
  if (VENDORED.some((pattern) => pattern.test(path))) return "vendored";
  return undefined;
}
