import { describe, expect, test } from "bun:test";
import { logArgs, newNonce, parseLog } from "./log.ts";

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);
const N = "0123456789abcdef0123456789abcdef";
const R = `\x1e${N}`;
const F = `\x1f${N}`;
const T = `\x1d${N}`;
const header = (
  sha: string,
  parents: string,
  trailers = "",
  date = "2026-03-02T10:00:00+09:00",
  subject = "feat(log): read a subject",
) => `${R}${sha}${F}${parents}${F}me@example.com${F}Me${F}${date}${F}${subject}${F}${trailers}${F}\0`;

describe("parseLog", () => {
  test("reads a commit's header, its co-authors and its files", () => {
    const output = `${header(A, B, `Mona <mona@example.com>${T}Bo <bo@example.com>`)}\n3\t1\tsrc/a.ts\0`;
    expect(parseLog(output, N)).toEqual([
      {
        sha: A,
        parents: [B],
        authorEmail: "me@example.com",
        authorName: "Me",
        authorDate: "2026-03-02T10:00:00+09:00",
        subject: "feat(log): read a subject",
        coAuthors: ["Mona <mona@example.com>", "Bo <bo@example.com>"],
        files: [{ path: "src/a.ts", added: 3, removed: 1 }],
      },
    ]);
  });

  test("counts a rename under its new path, and a binary file with no line counts", () => {
    const output = `${header(A, B)}\n1\t0\t\0old name.txt\0new name.txt\0-\t-\tlogo.png\0`;
    expect(parseLog(output, N)[0]?.files).toEqual([
      { path: "new name.txt", added: 1, removed: 0 },
      { path: "logo.png", added: undefined, removed: undefined },
    ]);
  });

  test("reads a merge with two parents and no files, and a root commit with none", () => {
    const [merge, root] = parseLog(`${header(A, `${B} ${C}`)}${header(C, "")}`, N);
    expect(merge?.parents).toEqual([B, C]);
    expect(merge?.files).toEqual([]);
    expect(root?.parents).toEqual([]);
  });

  test("keeps a tab or a newline inside a file name, which only -z makes safe", () => {
    expect(parseLog(`${header(A, B)}\n1\t0\tsrc/odd\tname.ts\0`, N)[0]?.files[0]?.path).toBe("src/odd\tname.ts");
    expect(parseLog(`${header(A, B)}\n1\t0\tline\nbreak.ts\0`, N)[0]?.files[0]?.path).toBe("line\nbreak.ts");
  });

  test("can't be fooled by a file name or trailer holding the plain separator characters", () => {
    // A path built to look like a second commit's header, under separators without this read's nonce.
    const forged = `x\x1e${C}\x1f\x1fme@example.com\x1fMe\x1f2026-01-01T00:00:00Z\x1f\x1f`;
    const output = `${header(A, B, "Ev\x1eil\x1f <e\x1d@x.com>")}\n1\t0\t${forged}\0`;
    const commits = parseLog(output, N);
    expect(commits).toHaveLength(1);
    expect(commits[0]?.coAuthors).toEqual(["Ev\x1eil\x1f <e\x1d@x.com>"]);
    expect(commits[0]?.files).toEqual([{ path: forged, added: 1, removed: 0 }]);
  });

  test("can't be fooled by a subject holding the plain separator characters, and reads an empty subject", () => {
    const forged = `feat: x\x1f\x1e${C}\x1f\x1fme@example.com\x1fMe\x1f2026-01-01T00:00:00Z\x1d\x1f`;
    const output = `${header(A, B, "Mona <mona@example.com>", undefined, forged)}\n1\t0\tsrc/a.ts\0${header(C, "", "", undefined, "")}`;
    const commits = parseLog(output, N);
    expect(commits.map((commit) => [commit.sha, commit.subject])).toEqual([
      [A, forged],
      [C, ""],
    ]);
    expect(commits[0]?.coAuthors).toEqual(["Mona <mona@example.com>"]);
    expect(commits[0]?.files).toEqual([{ path: "src/a.ts", added: 1, removed: 0 }]);
  });

  test("skips a commit whose author date isn't strict ISO 8601, and keeps the rest", () => {
    const output = `${header(A, B, "", "+10000-01-01T00:00:00+00:00")}${header(C, "")}`;
    expect(parseLog(output, N).map((commit) => commit.sha)).toEqual([C]);
  });

  test("gives nothing for empty output", () => {
    expect(parseLog("", N)).toEqual([]);
  });

  test.each([
    ["a header that never ends", `${R}${A}${F}${B}`, /without its header's end/],
    ["a SHA that isn't one", header("nope", B), /header that doesn't parse/],
    ["a line count that isn't a number", `${header(A, B)}\nx\t1\ta.ts\0`, /isn't a number/],
    ["a file line without a path", `${header(A, B)}\n1\t1\0`, /file line that doesn't parse/],
    ["a rename without its new path", `${header(A, B)}\n1\t0\t\0old.ts\0`, /rename without its new path/],
  ])("refuses %s", (_, output, message) => {
    expect(() => parseLog(output, N)).toThrow(message);
  });
});

describe("logArgs and newNonce", () => {
  test("a nonce is 32 hex digits, different each time", () => {
    const a = newNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newNonce()).not.toBe(a);
  });

  test("puts the nonce in every separator of the format", () => {
    const format = logArgs(N).find((arg) => arg.startsWith("--format=")) ?? "";
    expect(format).toContain(`%x1e${N}`);
    expect(format).toContain(`%x1f${N}`);
    expect(format).toContain(`separator=%x1d${N}`);
  });

  test("reads HEAD with files by default, headers only on request, or just the given commits", () => {
    expect(logArgs(N)).toContain("--numstat");
    expect(logArgs(N).at(-1)).toBe("HEAD");
    const headers = logArgs(N, { files: false });
    expect(headers).not.toContain("--numstat");
    expect(headers).not.toContain("-M");
    const some = logArgs(N, { commits: [A, B] });
    expect(some.slice(-3)).toEqual(["--no-walk=unsorted", A, B]);
    expect(some).not.toContain("HEAD");
  });

  test("refuses commits that aren't full SHAs, or none at all", () => {
    expect(() => logArgs(N, { commits: [] })).toThrow("full SHAs");
    expect(() => logArgs(N, { commits: ["HEAD"] })).toThrow("full SHAs");
    expect(() => logArgs(N, { commits: ["--all"] })).toThrow("full SHAs");
  });

  test("refuses a nonce that isn't 32 hex digits", () => {
    expect(() => logArgs("abc")).toThrow(/32 hex digits/);
    expect(() => logArgs(`${N.slice(0, 31)})`)).toThrow(/32 hex digits/);
  });
});
