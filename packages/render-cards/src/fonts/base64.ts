// Base64 in plain JavaScript, without Node's Buffer, so the renderer runs the same in a browser (the dashboard's Card
// studio): the HarfBuzz wasm the build inlines (harfbuzz-wasm.ts), the fonts embedded in a card (font-face.ts), and the
// fonts the studio fetches from its own site.

/** The bytes of a base64 string. */
export function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** `bytes` as base64, as Node's Buffer writes it. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  // In slices, so String.fromCharCode never gets more arguments than an engine allows.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
