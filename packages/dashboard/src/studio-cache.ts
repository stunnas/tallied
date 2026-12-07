// What the Card studio's fonts and logos share: each fetched file named by its recorded SHA-256, fetched once for the
// page's life, and forgotten when the fetch fails, so the next drawing tries again.

const SHA256 = /^[0-9a-f]{64}$/;

/**
 * `load` for each SHA-256, run once and kept; a rejected load isn't kept. Rejects without loading for a key that isn't
 * a SHA-256, which only a build bug would give, since every key comes from the build's own lists.
 */
export function onceBySha256<T>(load: (sha256: string) => Promise<T>): (sha256: string) => Promise<T> {
  const loaded = new Map<string, Promise<T>>();
  return (sha256) => {
    if (!SHA256.test(sha256)) return Promise.reject(new Error(`${JSON.stringify(sha256)} isn't a SHA-256`));
    let value = loaded.get(sha256);
    if (value === undefined) {
      value = load(sha256);
      loaded.set(sha256, value);
      value.catch(() => loaded.delete(sha256));
    }
    return value;
  };
}
