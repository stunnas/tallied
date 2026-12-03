import { describe, expect, test } from "bun:test";
import { GENERATED, LOCKFILES, skippedPath } from "./paths.ts";

describe("skippedPath", () => {
  // The files of the noise scenario in packages/fixtures (which depends on core, so core can't import it).
  test("in the noise scenario's files, skips the lockfiles, vendor/ and dist/, and counts src/ and docs/", () => {
    const files = ["src/app.ts", "bun.lock", "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "vendor/lib.js"];
    files.push("dist/app.min.js", "docs/guide.md");
    const skipped = Object.fromEntries(files.map((path) => [path, skippedPath(path)]));
    expect(skipped).toEqual({
      "src/app.ts": undefined,
      "bun.lock": "generated",
      "package-lock.json": "generated",
      "yarn.lock": "lockfile",
      "pnpm-lock.yaml": "generated",
      "vendor/lib.js": "vendored",
      "dist/app.min.js": "vendored",
      "docs/guide.md": undefined,
    });
  });

  test.each([
    ["node_modules/x/index.js", "generated"],
    ["sub/Cargo.lock", "generated"],
    ["Gemfile.lock", "lockfile"],
    ["app/go.sum", "lockfile"],
    [".idea/workspace.xml", "generated"],
    ["static/app.js.map", "generated"],
    ["third_party/vendor/lib.c", "vendored"],
  ])("skips %p as %p", (path, reason) => {
    expect(skippedPath(path)).toBe(reason as ReturnType<typeof skippedPath>);
  });

  test.each(["src/index.ts", "README.md", "src/vendorized.ts", "lib/lockfile.ts", "docs/yarn.lock.md"])(
    "counts %p",
    (path) => {
      expect(skippedPath(path)).toBeUndefined();
    },
  );

  test("Tallied's lockfiles are file names, not paths", () => {
    for (const name of LOCKFILES) expect(name).not.toContain("/");
  });

  test("every generated rule matches its own example", () => {
    const examples: Record<string, string> = {
      xcode_file: "a.xcuserstate",
      intellij_file: ".idea/x",
      cocoapods: "Pods/x",
      carthage_build: "Carthage/Build/x",
      composer_lock: "composer.lock",
      cargo_lock: "Cargo.lock",
      cargo_orig: "Cargo.toml.orig",
      deno_lock: "deno.lock",
      flake_lock: "flake.lock",
      bazel_lock: "MODULE.bazel.lock",
      node_modules: "node_modules/x",
      go_vendor: "vendor/github.com/x/y.go",
      go_lock: "Gopkg.lock",
      package_resolved: "Package.resolved",
      poetry_lock: "poetry.lock",
      pdm_lock: "pdm.lock",
      uv_lock: "uv.lock",
      pixi_lock: "pixi.lock",
      esy_lock: "esy.lock",
      npm_shrinkwrap_or_package_lock: "npm-shrinkwrap.json",
      pnpm_lock: "pnpm-lock.yaml",
      bun_lock: "bun.lockb",
      terraform_lock: ".terraform.lock.hcl",
      generated_yarn_plugnplay: ".pnp.cjs",
      godeps: "Godeps/x",
      htmlcov: "htmlcov/index.html",
      source_map: "a.css.map",
      pipenv_lock: "Pipfile.lock",
      gradle_wrapper: "gradlew",
      maven_wrapper: "mvnw.cmd",
      mise_lock: "mise.lock",
      secrets_baseline: ".secrets.baseline",
      julia_manifest: "Manifest.toml",
    };
    expect(Object.keys(examples).sort()).toEqual(Object.keys(GENERATED).sort());
    for (const [method, example] of Object.entries(examples)) expect(GENERATED[method]?.test(example)).toBe(true);
  });
});
