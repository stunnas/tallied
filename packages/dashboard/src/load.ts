// Loads the deployed data file and checks it with core's own reader, the one every Tallied reader uses, so the
// dashboard never shows figures from a file that doesn't match the schema. Every way it can fail ends in a problem and
// a hint the page shows: what happened and what to do, never a value from the file.

import { checkVersion, type DataFile, readDataFile } from "@tallied/core";

export type Loaded =
  | { readonly ok: true; readonly file: DataFile }
  | { readonly ok: false; readonly problem: string; readonly hint: string };

const UNREADABLE: Loaded = {
  ok: false,
  problem: "tallied.json couldn't be read.",
  hint: "The next run writes it again. If this stays, the runs page shows what went wrong.",
};

/** The file's schemaVersion, when it's JSON with one; only read once core's reader has refused the file. */
function versionOf(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? Reflect.get(value, "schemaVersion") : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the data file's text. A file in another schema version says which way it's out of step. */
export function readLoaded(text: string): Loaded {
  let parsed: ReturnType<typeof readDataFile>;
  try {
    parsed = readDataFile(text);
  } catch {
    return UNREADABLE;
  }
  if (parsed.ok) return { ok: true, file: parsed.value };
  const version = checkVersion(versionOf(text));
  if (version.kind === "older") {
    return {
      ok: false,
      problem: "tallied.json is from an older version of Tallied.",
      hint: "The next run writes it in the shape this dashboard reads.",
    };
  }
  if (version.kind === "newer") {
    return {
      ok: false,
      problem: "tallied.json is newer than this dashboard.",
      hint: "Reload the page: the run that wrote the file published its dashboard too.",
    };
  }
  return UNREADABLE;
}

export async function load(url: URL, fetcher: typeof fetch = fetch): Promise<Loaded> {
  let response: Response;
  try {
    response = await fetcher(url, { cache: "no-cache" });
  } catch {
    return { ok: false, problem: "The data file couldn't be reached.", hint: "Check your connection, then reload." };
  }
  if (response.status === 404) {
    return {
      ok: false,
      problem: "No tallied.json here yet.",
      hint: "It appears after your first run finishes and you approve it. The runs page shows where it stands.",
    };
  }
  if (!response.ok) {
    return { ok: false, problem: `The data file didn't load (HTTP ${response.status}).`, hint: "Reload in a minute." };
  }
  let text: string;
  try {
    text = await response.text();
  } catch {
    return {
      ok: false,
      problem: "The data file stopped loading partway.",
      hint: "Check your connection, then reload.",
    };
  }
  return readLoaded(text);
}
