// SHA-256 as lowercase hex through the Web Crypto API, which Node, Bun and browsers share, so the renderer and the
// dashboard's Card studio check fetched fonts and logos against their recorded hashes with the same code.

/** `bytes`' SHA-256, as 64 lowercase hex digits. */
export async function sha256Hex(bytes: Uint8Array | ArrayBuffer): Promise<string> {
  // A copy, so the digest reads an ArrayBuffer whatever buffer a Uint8Array's bytes sit in.
  const data = bytes instanceof Uint8Array ? new Uint8Array(bytes) : bytes;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
