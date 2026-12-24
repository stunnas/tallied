// Keeps Settings' draft in this tab's session storage, so a reload or a visit to another page keeps it, while another
// tab starts from GitHub's file and closing the tab loses it. Only the texts are kept: the file as opened, the draft's
// text, the texts before each edit (for Undo) and the PR it was last saved as. reopenDraft (settings-draft.ts) checks
// them again with the run's reader when Settings opens; this file brings in no reader, so app.tsx can keep the draft
// without loading it. Session storage sits on the account's shared github.io origin, beside the sign-in (sign-in.ts):
// another of the account's Pages sites could read it, as it could the token, which reads tallied.yml from GitHub
// anyway. Signing out, or GitHub ending the sign-in, removes it with the draft.
import type { Browser } from "./sign-in.ts";

/** Where the draft is kept in session storage. */
export const DRAFT_KEY = "tallied.draft";

/** A draft as kept: texts only. */
export interface KeptDraft {
  readonly original: string;
  readonly text: string;
  readonly history: readonly string[];
  readonly saved?: { readonly url: string; readonly text: string };
}

/** Keeps the draft, or, with none, removes the one kept. Storage that's full or blocked keeps nothing, and says nothing. */
export function keepDraft(storage: Browser["storage"], draft: KeptDraft | undefined): void {
  try {
    if (draft === undefined) {
      storage.removeItem(DRAFT_KEY);
      return;
    }
    const { original, text, history, saved } = draft;
    storage.setItem(
      DRAFT_KEY,
      JSON.stringify(saved === undefined ? { original, text, history } : { original, text, history, saved }),
    );
  } catch {
    // A draft too big to keep, or storage the browser blocks, lasts only in the page's memory, as before.
  }
}

/** The draft kept in this tab, if one is there and has the shape keepDraft gives it; anything else is removed. */
export function keptDraft(storage: Browser["storage"]): KeptDraft | undefined {
  let stored: unknown;
  try {
    stored = JSON.parse(storage.getItem(DRAFT_KEY) ?? "null");
  } catch {
    stored = undefined;
  }
  if (stored === null) return undefined;
  const kept = shaped(stored);
  if (kept === undefined) keepDraft(storage, undefined);
  return kept;
}

function shaped(stored: unknown): KeptDraft | undefined {
  if (typeof stored !== "object" || stored === null) return undefined;
  const { original, text, history, saved } = stored as Record<string, unknown>;
  if (typeof original !== "string" || typeof text !== "string") return undefined;
  if (!Array.isArray(history) || !history.every((t): t is string => typeof t === "string")) return undefined;
  if (saved === undefined) return { original, text, history };
  if (typeof saved !== "object" || saved === null) return undefined;
  const { url, text: savedText } = saved as Record<string, unknown>;
  if (typeof url !== "string" || !url.startsWith("https://github.com/") || typeof savedText !== "string")
    return undefined;
  return { original, text, history, saved: { url, text: savedText } };
}
