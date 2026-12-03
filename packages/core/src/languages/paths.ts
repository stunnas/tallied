// Which changed files won't count toward a user's lines: vendored code, generated files and lockfiles. GitHub's
// language bar leaves out similar files: Tallied uses Linguist's path rules, without its content checks, plus a few
// lockfiles of its own. The Linguist parts are copied from GitHub Linguist (MIT), see LINGUIST-LICENSE.
//
// - Vendored: the path patterns in Linguist's lib/linguist/vendor.yml, extracted into linguist-languages.json at the
//   pinned release (extract-linguist.ts).
// - Generated: the checks in Linguist's lib/linguist/generated.rb that look at the path alone, copied by hand from the
//   pinned release, one regular expression per Ruby method, named after it. The checks that read a file's contents
//   (minified files, source maps by content, protocol buffers and the like) are left out: the git half doesn't read
//   file contents. GENERATED_RB_BLOB records which generated.rb this was copied from; extract-linguist.ts says how to
//   update it.
// - Lockfiles: package managers' lockfiles that generated.rb doesn't list, added by Tallied.
//
// Paths come from repos anyone with push access can write to, and JavaScript's regex engine, unlike Ruby's, doesn't
// memoize backtracking. So VENDOR_REWRITES replaces a vendor.yml pattern whose overlapping repeats backtrack badly with
// one that matches the same paths, and a path longer than MAX_CHECKED_PATH skips the pattern checks: skippedPath
// returns undefined for it, and the caller decides whether it counts (the git half leaves its lines out).

import linguist from "./linguist-languages.json" with { type: "json" };

export type SkippedPath = "vendored" | "generated" | "lockfile";

/** vendor.yml patterns that backtrack badly in JavaScript, each with an equivalent that doesn't. */
export const VENDOR_REWRITES: Readonly<Record<string, string>> = {
  // Polynomial in the runs of digits (about N^4): [^.]* overlaps \d+, and the unescaped . matches a digit too.
  "(^|/)mootools([^.]*)\\d+\\.\\d+.\\d+([^.]*)\\.js$": "(^|/)mootools[^.]*\\d\\.\\d+.\\d[^.]*\\.js$",
};

/** Paths longer than this skip the pattern checks, which bounds their cost; git paths are rarely near it. */
export const MAX_CHECKED_PATH = 1024;

const VENDORED: readonly RegExp[] = linguist.vendored.map((pattern) => new RegExp(VENDOR_REWRITES[pattern] ?? pattern));

/** The git blob of lib/linguist/generated.rb at the pinned commit, which GENERATED was copied from. */
export const GENERATED_RB_BLOB = "3a07a0e1657a8e23894fc7cd51e1229b2d2fa720";

/** generated.rb's path-only checks at the pinned release, by method name. */
export const GENERATED: Readonly<Record<string, RegExp>> = {
  xcode_file: /\.(nib|xcworkspacedata|xcuserstate)$/,
  intellij_file: /(?:^|\/)\.idea\//,
  generated_graphql_relay: /__generated__\//,
  generated_net_designer_file: /\.designer\.(cs|vb)$/i,
  generated_net_specflow_feature_file: /\.feature\.cs$/i,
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
  generated_by_zephir: /.\.zep\.(?:c|h|php)$/,
  htmlcov: /(?:^|\/)htmlcov\//,
  source_map: /(\.css|\.js)\.map$/i,
  pipenv_lock: /Pipfile\.lock/,
  gradle_wrapper: /(?:^|\/)gradlew(?:\.bat)?$/i,
  maven_wrapper: /(?:^|\/)mvnw(?:\.cmd)?$/i,
  mise_lock: /(?:^|\/)mise(?:\.[^/]+)?\.lock$/,
  secrets_baseline: /(?:^|\/)\.secrets\.baseline$/,
  julia_manifest: /(?:^|\/)(Julia)?Manifest(-v\d+\.\d+)?\.toml$/,
  generated_pascal_tlb: /_tlb\.pas$/i,
  generated_sqlx_query: /(?:^|\/)\.sqlx\/query-[a-f\d]{64}\.json$/,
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

/** Why a changed file is left out, or undefined when none of these rules applies or the path is too long to check. */
export function skippedPath(path: string): SkippedPath | undefined {
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (LOCKFILE_NAMES.has(base)) return "lockfile";
  if (path.length > MAX_CHECKED_PATH) return undefined;
  if (Object.values(GENERATED).some((pattern) => pattern.test(path))) return "generated";
  if (VENDORED.some((pattern) => pattern.test(path))) return "vendored";
  return undefined;
}
