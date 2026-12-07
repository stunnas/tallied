// Loads the deployed data file and checks it with core's own reader, the one every Tallied reader uses, so the
// dashboard never shows figures from a file that doesn't match the schema.

import { type DataFile, readDataFile } from "@tallied/core";

export type Loaded =
  | { readonly ok: true; readonly file: DataFile }
  | { readonly ok: false; readonly problem: string; readonly hint: string };

/** Reads the data file's text; the problem and hint say what happened and what to do, never a value from the file. */
export function readLoaded(text: string): Loaded {
  const parsed = readDataFile(text);
  if (parsed.ok) return { ok: true, file: parsed.value };
  return {
    ok: false,
    problem: "tallied.json doesn't match the schema this dashboard reads.",
    hint: "If you just updated Tallied, the next run rewrites the file in the new shape.",
  };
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
  return readLoaded(await response.text());
}
