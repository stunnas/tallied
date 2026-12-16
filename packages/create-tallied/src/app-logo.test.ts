import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { offerLogo, revealCommand, saveLogoIn } from "./app-logo.ts";
import { fakeLogo } from "./fake-github.ts";
import { logoPng } from "./logo.ts";

const SETTINGS = "https://github.com/settings/apps/tallied-run-octo-cat";

describe("offering an App's logo", () => {
  test("saves it, shows it, and says where on the App's page to upload it", async () => {
    const logo = fakeLogo();
    const lines: string[] = [];
    await offerLogo({ ...logo.io, say: (line) => lines.push(line) }, "run", SETTINGS);
    expect(logo.saved.map((s) => s.name)).toEqual(["tallied-run-app-logo.png"]);
    expect(logo.saved[0]?.png).toEqual(logoPng("run"));
    expect(logo.revealed).toEqual(["/tmp/tallied-logo-test/tallied-run-app-logo.png"]);
    expect(lines).toEqual([
      `The run App's logo is saved at /tmp/tallied-logo-test/tallied-run-app-logo.png. To use it, on the App's page under Display information choose Upload a logo: ${SETTINGS}`,
    ]);
  });

  test("gives the sign-in App its own, with the key badge", async () => {
    const logo = fakeLogo();
    await offerLogo({ ...logo.io, say: () => {} }, "sign-in", SETTINGS);
    expect(logo.saved.map((s) => s.name)).toEqual(["tallied-sign-in-app-logo.png"]);
    expect(logo.saved[0]?.png).toEqual(logoPng("sign-in"));
  });

  test("a logo that can't be saved is a note, and nothing is shown", async () => {
    const logo = fakeLogo({ fails: true });
    const lines: { line: string; tone: string | undefined }[] = [];
    await offerLogo({ ...logo.io, say: (line, tone) => lines.push({ line, tone }) }, "run", SETTINGS);
    expect(logo.revealed).toEqual([]);
    expect(lines).toEqual([
      {
        line: "The run App's logo couldn't be saved (no space left on device), so it keeps GitHub's default picture.",
        tone: "note",
      },
    ]);
  });
});

describe("saveLogoIn", () => {
  test("writes the PNG as it is, in a new folder of its own under the root, and gives its path", async () => {
    const root = await mkdtemp(join(tmpdir(), "tallied-logo-test-"));
    try {
      const png = new Uint8Array([1, 2, 3]);
      const first = await saveLogoIn(root, "logo.png", png);
      const second = await saveLogoIn(root, "logo.png", png);
      if (!("path" in first) || !("path" in second)) throw new Error("not saved");
      expect(new Uint8Array(await readFile(first.path))).toEqual(png);
      expect(dirname(dirname(first.path))).toBe(root);
      // Each save gets its own folder, so one never overwrites another.
      expect(dirname(second.path)).not.toBe(dirname(first.path));
    } finally {
      await rm(root, { recursive: true });
    }
  });

  test("a root it can't write in gives the reason, not a throw", async () => {
    const saved = await saveLogoIn(join(tmpdir(), "tallied-no-such-folder", "deeper"), "logo.png", new Uint8Array(1));
    expect("problem" in saved && saved.problem).toContain("ENOENT");
  });
});

describe("revealCommand", () => {
  test("selects the file where the platform can, and opens its folder where it can't", () => {
    expect(revealCommand("/tmp/x/logo.png", "darwin")).toEqual(["open", ["-R", "/tmp/x/logo.png"]]);
    expect(revealCommand("C:\\Temp\\x\\logo.png", "win32")).toEqual(["explorer", ["/select,C:\\Temp\\x\\logo.png"]]);
    expect(revealCommand("/tmp/x/logo.png", "linux")).toEqual(["xdg-open", ["/tmp/x"]]);
    expect(revealCommand("/logo.png", "linux")).toEqual(["xdg-open", ["/"]]);
  });

  test("on Windows, a path with a space opens its folder: Explorer can't read a quoted /select", () => {
    expect(revealCommand("C:\\Users\\A B\\Temp\\logo.png", "win32")).toEqual(["explorer", ["C:\\Users\\A B\\Temp"]]);
  });
});
