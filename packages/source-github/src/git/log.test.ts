import { describe, expect, test } from "bun:test";
import { parseLog } from "./log.ts";

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);
const header = (sha: string, parents: string, trailers = "") =>
  `\x1e${sha}\x1f${parents}\x1fme@example.com\x1fMe\x1f2026-03-02T10:00:00+09:00\x1f${trailers}\x1f\0`;

describe("parseLog", () => {
  test("reads a commit's header, its co-authors and its files", () => {
    const output = `${header(A, B, "Mona <mona@example.com>\x1dBo <bo@example.com>")}\n3\t1\tsrc/a.ts\0`;
    expect(parseLog(output)).toEqual([
      {
        sha: A,
        parents: [B],
        authorEmail: "me@example.com",
        authorName: "Me",
        authorDate: "2026-03-02T10:00:00+09:00",
        coAuthors: ["Mona <mona@example.com>", "Bo <bo@example.com>"],
        files: [{ path: "src/a.ts", added: 3, removed: 1 }],
      },
    ]);
  });

  test("counts a rename under its new path, and a binary file with no line counts", () => {
    const output = `${header(A, B)}\n1\t0\t\0old name.txt\0new name.txt\0-\t-\tlogo.png\0`;
    expect(parseLog(output)[0]?.files).toEqual([
      { path: "new name.txt", added: 1, removed: 0 },
      { path: "logo.png", added: undefined, removed: undefined },
    ]);
  });

  test("reads a merge with two parents and no files, and a root commit with none", () => {
    const output = `${header(A, `${B} ${C}`)}${header(C, "")}`;
    const [merge, root] = parseLog(output);
    expect(merge?.parents).toEqual([B, C]);
    expect(merge?.files).toEqual([]);
    expect(root?.parents).toEqual([]);
  });

  test("keeps a tab or a newline inside a file name, which only -z makes safe", () => {
    expect(parseLog(`${header(A, B)}\n1\t0\tsrc/odd\tname.ts\0`)[0]?.files[0]?.path).toBe("src/odd\tname.ts");
    expect(parseLog(`${header(A, B)}\n1\t0\tline\nbreak.ts\0`)[0]?.files[0]?.path).toBe("line\nbreak.ts");
  });

  test("gives nothing for empty output", () => {
    expect(parseLog("")).toEqual([]);
  });

  test.each([
    ["a header that never ends", `\x1e${A}\x1f${B}`],
    ["a SHA that isn't one", header("nope", B)],
    ["a line count that isn't a number", `${header(A, B)}\nx\t1\ta.ts\0`],
    ["a file line without a path", `${header(A, B)}\n1\t1\0`],
    ["a rename without its new path", `${header(A, B)}\n1\t0\t\0old.ts\0`],
  ])("refuses %s", (_, output) => {
    expect(() => parseLog(output)).toThrow();
  });
});
