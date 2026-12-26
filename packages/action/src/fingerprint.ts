// The fingerprint of a group's only active private repo, for core's private-groups.ts: an HMAC-SHA256 of the group's
// label and the repo's node ID, keyed with the TALLIED_FINGERPRINT_KEY secret, cut to core's FINGERPRINT_LENGTH hex
// digits. Without the key no one can work a fingerprint out from an ID, or an ID back from one, so the data file's
// settings can record which repo an approved group showed without pointing at it; with the label in it, two groups
// showing the same repo don't share a fingerprint. The key is long random text, set once; changing it makes every
// approved group wait for approval once more.
import { createHmac } from "node:crypto";
import { FINGERPRINT_LENGTH, type Fingerprint } from "@tallied/core";

/** The shortest key the run takes. The template README's command makes 44 characters. */
export const MIN_KEY_LENGTH = 32;

/**
 * The fingerprint maker for `key`, or undefined when there's no key, or one that can't keep fingerprints secret:
 * shorter than MIN_KEY_LENGTH or one character over and over. The spaces around a key are left out, of the checks and
 * of the hash, so saving the same key with a new line after it changes nothing.
 */
export function fingerprinter(key: string | undefined): Fingerprint | undefined {
  if (key === undefined) return undefined;
  const kept = key.trim();
  if (kept.length < MIN_KEY_LENGTH || new Set(kept).size < 2) return undefined;
  return (label, repoId) =>
    createHmac("sha256", kept).update(`${label}\n${repoId}`).digest("hex").slice(0, FINGERPRINT_LENGTH);
}
