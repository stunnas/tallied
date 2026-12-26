// A private repo's fingerprint, for core's private-groups.ts: an HMAC-SHA256 of its node ID keyed with the
// TALLIED_FINGERPRINT_KEY secret, cut to core's FINGERPRINT_LENGTH hex digits. Without the key no one can work a
// fingerprint out from an ID, or an ID back from one, so the data file's settings can record which repo an approved
// group showed without pointing at it. The key is any long random text, set once; changing it makes every approved
// group wait for approval once more.
import { createHmac } from "node:crypto";
import { FINGERPRINT_LENGTH, type Fingerprint } from "@tallied/core";

/** The shortest key the run takes: below it a key could be guessed, so the run treats it as missing. */
export const MIN_KEY_LENGTH = 16;

/** The fingerprint maker for `key`, or undefined when there's no key or it's too short to keep fingerprints secret. */
export function fingerprinter(key: string | undefined): Fingerprint | undefined {
  if (key === undefined || key.trim().length < MIN_KEY_LENGTH) return undefined;
  return (repoId) => createHmac("sha256", key).update(repoId).digest("hex").slice(0, FINGERPRINT_LENGTH);
}
