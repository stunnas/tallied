// After an App is made: its logo (logo.ts) saved to a file and shown, and where on GitHub to upload it. GitHub sets an
// App's logo only through its settings page, so this is the one step left to the person; skipping it changes nothing
// but how the App looks in lists. Best effort: a logo that can't be drawn or saved is a note saying why, never a stop.
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type LogoKind, logoPng } from "./logo.ts";
import type { Say } from "./ui.ts";

/** Where a saved logo is, or why it couldn't be saved. */
export type Saved = { readonly path: string } | { readonly problem: string };

/** Saving and showing the logo, so tests can stand in for the file system and the file manager. */
export interface LogoIo {
  /** Saves the PNG under `name` in a folder of its own. */
  readonly saveLogo: (name: string, png: Uint8Array) => Promise<Saved>;
  /** Shows the file in the file manager, best effort (its path is printed too). */
  readonly reveal: (path: string) => Promise<void>;
}

const FILE: Record<LogoKind, string> = { run: "tallied-run-app-logo.png", "sign-in": "tallied-sign-in-app-logo.png" };
const LABEL: Record<LogoKind, string> = { run: "run App", "sign-in": "sign-in App" };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Saves the App's logo, shows it, and says where to upload it: the App's settings page, under Display information. */
export async function offerLogo(io: LogoIo & { readonly say: Say }, kind: LogoKind, settings: string): Promise<void> {
  const skipped = (why: string) =>
    io.say(`The ${LABEL[kind]}'s logo couldn't be saved (${why}), so it keeps GitHub's default picture.`, "note");
  let png: Uint8Array;
  try {
    png = logoPng(kind);
  } catch (error) {
    // The logo tests draw both, so this is only a guard: a mark the logo can't draw never stops a setup.
    skipped(message(error));
    return;
  }
  const saved = await io.saveLogo(FILE[kind], png);
  if ("problem" in saved) {
    skipped(saved.problem);
    return;
  }
  await io.reveal(saved.path);
  io.say(
    `The ${LABEL[kind]}'s logo is saved at ${saved.path}. To use it, on the App's page under Display information choose Upload a logo: ${settings}`,
    "note",
  );
}

/** Saves the PNG as `name` in a new folder of its own under `root`, such as the system's temporary folder. */
export async function saveLogoIn(root: string, name: string, png: Uint8Array): Promise<Saved> {
  try {
    const path = join(await mkdtemp(join(root, "tallied-logo-")), name);
    await writeFile(path, png);
    return { path };
  } catch (error) {
    return { problem: message(error) };
  }
}

/** The folder a path is in, for either separator. */
const folderOf = (path: string) => path.slice(0, Math.max(1, path.lastIndexOf("/"), path.lastIndexOf("\\")));

/** The command that shows a file in the platform's file manager, selected where it can be. */
export function revealCommand(path: string, platform: NodeJS.Platform): [string, string[]] {
  if (platform === "darwin") return ["open", ["-R", path]];
  // Explorer can't read a quoted /select, which Node quotes when the path has a space: then it opens the folder.
  if (platform === "win32")
    return path.includes(" ") ? ["explorer", [folderOf(path)]] : ["explorer", [`/select,${path}`]];
  // Most Linux file managers can't select a file from the command line: open its folder.
  return ["xdg-open", [folderOf(path)]];
}
