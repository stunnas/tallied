// The config's `exclude` globs, matched against a changed file's path, implementing the syntax `exclude`'s description
// in core's schema/config.ts gives users; keep the two in step, and the summary of it in the dashboard's Settings
// (packages/dashboard/src/settings-sections.tsx, Advanced). A glob with a slash is matched against the whole path
// from the repo's root; one without is matched against the file name in any folder, so `*.snap` excludes every
// snapshot. A `**` segment matches any number of folders, none included (`docs/**/x.md` matches `docs/x.md`); within a
// segment, `*` matches any run of characters and `?` one character, never a slash (a `**` inside a segment acts as `*`).
// A leading slash anchors to the root, as it does anyway, and a trailing slash means everything in that folder (`docs/`
// is `docs/**`). A `**` at the end needs at least one name after it, so, as in git, `docs/**` doesn't match a file
// named `docs`. Everything else matches itself, so `!`, `{a,b}` and `[abc]` have no special meaning, and case matters,
// as it does in git.
//
// Paths come from repos anyone with push access can write to, so matching can't backtrack without limit: both levels
// use the greedy wildcard match that returns only to the last star, which takes time proportional to the path times
// the glob at most. No regular expression is run on a path.

/** Greedy wildcard match with `*` and `?` over two sequences, where `matchOne` compares one item of each. */
function wildcard<P, T>(
  pattern: readonly P[],
  text: readonly T[],
  isStar: (p: P) => boolean,
  matchOne: (p: P, t: T) => boolean,
): boolean {
  let p = 0;
  let t = 0;
  let starP = -1;
  let starT = 0;
  while (t < text.length) {
    const current = pattern[p];
    if (current !== undefined && isStar(current)) {
      starP = p++;
      starT = t;
    } else if (current !== undefined && matchOne(current, text[t] as T)) {
      p++;
      t++;
    } else if (starP !== -1) {
      p = starP + 1;
      t = ++starT;
    } else {
      return false;
    }
  }
  while (p < pattern.length && isStar(pattern[p] as P)) p++;
  return p === pattern.length;
}

/** One segment of a glob against one segment of a path. */
function segmentMatches(glob: string, segment: string): boolean {
  return wildcard(
    [...glob],
    [...segment],
    (c) => c === "*",
    (c, s) => c === "?" || c === s,
  );
}

/** A whole glob, split into segments, against a whole path, split into segments. */
function pathMatches(glob: readonly string[], path: readonly string[]): boolean {
  return wildcard(glob, path, (g) => g === "**", segmentMatches);
}

/** A test that's true when a path matches any of the globs. */
export function compileExclude(globs: readonly string[]): (path: string) => boolean {
  const byPath = globs
    .filter((glob) => glob.includes("/"))
    .map((glob) => glob.replace(/^\/+/, "").replace(/\/$/, "/**").split("/"))
    // A trailing ** must match at least one name: `docs/**` is what's inside docs, not docs itself.
    .map((segments) => (segments.at(-1) === "**" ? [...segments, "*"] : segments));
  const byName = globs.filter((glob) => !glob.includes("/"));
  return (path) => {
    const segments = path.split("/");
    const name = segments.at(-1) ?? "";
    return byPath.some((glob) => pathMatches(glob, segments)) || byName.some((glob) => segmentMatches(glob, name));
  };
}
