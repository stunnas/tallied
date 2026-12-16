// After an App is made: its logo (logo.ts) saved to a file and shown, and where on GitHub to upload it. GitHub sets an
// App's logo only through its settings page, so this is the one step left to the person; skipping it changes nothing
// but how the App looks in lists. Best effort: a logo that can't be saved is a note, never a stop.

import { type LogoKind, logoPng } from "./logo.ts";
import type { Say } from "./ui.ts";

/** Saving and showing the logo, so tests can stand in for the file system and the file manager. */
export interface LogoIo {
  /** Saves the PNG under `name` in a folder of its own; its path, or undefined when it couldn't. */
  readonly saveLogo: (name: string, png: Uint8Array) => Promise<string | undefined>;
  /** Shows the file in the file manager, best effort (its path is printed too). */
  readonly reveal: (path: string) => Promise<void>;
}

const FILE: Record<LogoKind, string> = { run: "tallied-run-app-logo.png", "sign-in": "tallied-sign-in-app-logo.png" };
const LABEL: Record<LogoKind, string> = { run: "run App", "sign-in": "sign-in App" };

/** Saves the App's logo, shows it, and says where to upload it: the App's settings page, under Display information. */
export async function offerLogo(io: LogoIo & { readonly say: Say }, kind: LogoKind, settings: string): Promise<void> {
  const path = await io.saveLogo(FILE[kind], logoPng(kind));
  if (path === undefined) {
    io.say(`The ${LABEL[kind]}'s logo couldn't be saved, so it keeps GitHub's default picture.`, "note");
    return;
  }
  await io.reveal(path);
  io.say(
    `The ${LABEL[kind]}'s logo is saved at ${path}. To use it, on the App's page under Display information choose Upload a logo: ${settings}`,
    "note",
  );
}

/** The command that shows a file in the platform's file manager, selected where it can be. */
export function revealCommand(path: string, platform: NodeJS.Platform): [string, string[]] {
  if (platform === "darwin") return ["open", ["-R", path]];
  if (platform === "win32") return ["explorer", [`/select,${path}`]];
  // Most Linux file managers can't select a file from the command line: open its folder.
  return ["xdg-open", [path.slice(0, Math.max(1, path.lastIndexOf("/")))]];
}
