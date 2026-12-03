// The config's `exclude` globs, matched against a changed file's path. A glob with a slash is matched against the whole
// path from the repo's root; one without is matched against the file name in any folder, so `*.snap` excludes every
// snapshot. `**` matches any run of characters, slashes included; `*` any run within one path segment; `?` one character
// within a segment. A leading slash anchors to the root, as it does anyway, and a trailing slash means everything in that
// folder (`docs/` is `docs/**`). Everything else matches itself, so `!`, `{a,b}` and `[abc]` have no special meaning,
// and case matters, as it does in git.

function toRegExp(glob: string): RegExp {
  let source = "";
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index] as string;
    if (char === "*" && glob[index + 1] === "*") {
      // Any number of consecutive stars beyond two is still "**".
      while (glob[index + 1] === "*") index++;
      // "**/" also matches no folder at all, so "docs/**/x" matches "docs/x".
      if (glob[index + 1] === "/") {
        index++;
        source += "(?:.*/)?";
      } else {
        source += ".*";
      }
    } else if (char === "*") {
      source += "[^/]*";
    } else if (char === "?") {
      source += "[^/]";
    } else {
      source += char.replace(/[\\^$.|+()[\]{}]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`);
}

/** A test that's true when a path matches any of the globs. */
export function compileExclude(globs: readonly string[]): (path: string) => boolean {
  const withSlash = globs.filter((glob) => glob.includes("/"));
  const byPath = withSlash.map((glob) => toRegExp(glob.replace(/^\/+/, "").replace(/\/$/, "/**")));
  const byName = globs.filter((glob) => !glob.includes("/")).map(toRegExp);
  return (path) => {
    const name = path.slice(path.lastIndexOf("/") + 1);
    return byPath.some((pattern) => pattern.test(path)) || byName.some((pattern) => pattern.test(name));
  };
}
