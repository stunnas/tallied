// The fonts the Card studio draws cards with, fetched from the page's own site: each run publishes every font file
// render-cards ships at dashboard/fonts/<sha256>.txt, in base64 (scripts/build.ts). The renderer asks for a file by its
// path in render-cards' fonts folder; this finds the file's SHA-256 in fonts/fonts.json, fetches it by that name, and
// the renderer checks the bytes against the same SHA-256 before using them (render-cards' readFontFile).
import manifest from "../../render-cards/fonts/fonts.json";

interface ManifestFamily {
  readonly folder: string;
  readonly files: readonly { readonly file: string; readonly sha256: string }[];
}

const SHA256_BY_PATH: ReadonlyMap<string, string> = new Map(
  Object.values(manifest.families as unknown as Record<string, ManifestFamily>).flatMap((family) =>
    family.files.map((file) => [`${family.folder}/${file.file}`, file.sha256] as const),
  ),
);

/** A font file's bytes by its path in render-cards' fonts folder, fetched once from `dashboard` (the page's folder). */
export function fontFiles(dashboard: URL): (path: string) => Promise<Uint8Array> {
  const fetched = new Map<string, Promise<Uint8Array>>();
  return (path) => {
    const sha256 = SHA256_BY_PATH.get(path);
    if (sha256 === undefined) return Promise.reject(new Error(`${path} isn't a font Tallied ships`));
    let bytes = fetched.get(sha256);
    if (bytes === undefined) {
      bytes = fetchFont(new URL(`fonts/${sha256}.txt`, dashboard));
      fetched.set(sha256, bytes);
      // A failed fetch isn't kept, so the next drawing tries again.
      bytes.catch(() => fetched.delete(sha256));
    }
    return bytes;
  };
}

async function fetchFont(url: URL): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`a font file couldn't be fetched (HTTP ${response.status})`);
  return Uint8Array.from(atob((await response.text()).trim()), (c) => c.charCodeAt(0));
}
