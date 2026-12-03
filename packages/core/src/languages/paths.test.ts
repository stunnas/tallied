import { describe, expect, test } from "bun:test";
import linguist from "./linguist-languages.json" with { type: "json" };
import { GENERATED, GENERATED_RB_BLOB, LOCKFILES, MAX_CHECKED_PATH, skippedPath, VENDOR_REWRITES } from "./paths.ts";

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

  test("counts an empty path", () => {
    expect(skippedPath("")).toBeUndefined();
  });

  test("still skips a lockfile by name past MAX_CHECKED_PATH, and leaves any other path that long unchecked", () => {
    const deep = `${"a/".repeat(MAX_CHECKED_PATH)}`;
    expect(skippedPath(`${deep}yarn.lock`)).toBe("lockfile");
    expect(skippedPath(`${deep}vendor/x.js`)).toBeUndefined();
  });

  test("runs every pattern quickly on paths built to make backtracking slow", () => {
    // Each crafted path matches no rule, so every pattern runs over it in full. The limit is a coarse guard: these take
    // about 15-30 ms in all under Bun and Node, and the original mootools pattern took 625 ms on a shorter version of
    // the first (250 digits each side).
    const crafted = [
      `mootools${"1".repeat(500)}.${"1".repeat(500)}`,
      `${"/mootools1".repeat(34)}.${"1".repeat(680)}`,
      `${"/mootools1".repeat(34)}.${"1".repeat(675)}.jsx`,
      `${"a/".repeat(500)}x`,
      " ".repeat(MAX_CHECKED_PATH),
      `${"x".repeat(MAX_CHECKED_PATH - 6)}.d.tsx`,
      `${"a".repeat(MAX_CHECKED_PATH - 11)}import.cssx`,
    ];
    const started = performance.now();
    for (const path of crafted) expect(skippedPath(path)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(1000);
  });

  test("checks a vendored path exactly MAX_CHECKED_PATH long, and leaves one a character longer unchecked", () => {
    const at = `vendor/${"x".repeat(MAX_CHECKED_PATH - "vendor/".length - 3)}.js`;
    expect(at).toHaveLength(MAX_CHECKED_PATH);
    expect(skippedPath(at)).toBe("vendored");
    expect(skippedPath(`vendor/x${at.slice("vendor/".length)}`)).toBeUndefined();
  });

  test("each rewrite replaces a vendor.yml pattern and matches the same paths as it", () => {
    const samples: Record<string, readonly string[]> = {
      "(^|/)mootools([^.]*)\\d+\\.\\d+.\\d+([^.]*)\\.js$": [
        "mootools-1.2.4-core.js",
        "js/mootools-1.4.5.js",
        "mootools-core-1.4.5-full-compat.js",
        "mootools.js",
        "mootools-1.2.js",
        "notmootools-1.2.3.js",
        "mootools-1.2.4-core.jsx",
        "mootools-1a2b3.js",
      ],
    };
    expect(Object.keys(samples).sort()).toEqual(Object.keys(VENDOR_REWRITES).sort());
    for (const [original, rewrite] of Object.entries(VENDOR_REWRITES)) {
      expect(linguist.vendored).toContain(original);
      const list = samples[original] ?? [];
      const results = list.map((sample) => new RegExp(original).test(sample));
      expect(results).toContain(true);
      expect(results).toContain(false);
      for (const sample of list) expect(new RegExp(rewrite).test(sample)).toBe(new RegExp(original).test(sample));
    }
  });

  test("records which generated.rb the rules were copied from", () => {
    expect(GENERATED_RB_BLOB).toBe("3a07a0e1657a8e23894fc7cd51e1229b2d2fa720");
  });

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
      generated_graphql_relay: "src/__generated__/q.graphql.ts",
      generated_net_designer_file: "Form1.Designer.cs",
      generated_net_specflow_feature_file: "Login.feature.cs",
      generated_by_zephir: "ext/a.zep.c",
      generated_pascal_tlb: "Lib_TLB.pas",
      generated_sqlx_query: `.sqlx/query-${"a".repeat(64)}.json`,
    };
    expect(Object.keys(examples).sort()).toEqual(Object.keys(GENERATED).sort());
    for (const [method, example] of Object.entries(examples)) expect(GENERATED[method]?.test(example)).toBe(true);
  });
});
