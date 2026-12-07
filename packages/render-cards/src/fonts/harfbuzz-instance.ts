// What subset.ts and shape.ts share about running a HarfBuzz wasm: loading it once, giving up on an instance that
// trapped or aborted, and copying a font into its memory.
//
// A trap (a WebAssembly.RuntimeError) or an abort thrown from a host import unwinds out of the wasm without restoring
// its stack pointer or its allocator, so the instance's state is unknown afterwards. Such an instance is "poisoned":
// nothing runs in it again, not even the frees that would normally follow, and the next load makes a fresh one, as
// Emscripten's own loader refuses every call after an abort. The engine's own stack overflow (a RangeError) unwinds the
// same way, so any error from a call into the wasm counts, except the HarfBuzzErrors this code throws on purpose.

/** An error this code throws on purpose, after a check, with the instance still in a known state. */
export class HarfBuzzError extends Error {}

/** Thrown by a host import when the wasm calls abort or exit. */
export class HarfBuzzAbort extends Error {}

/** Whether `error`, thrown during a call into the wasm, may have left the instance in an unknown state. */
export function isTrap(error: unknown): boolean {
  return !(error instanceof HarfBuzzError);
}

/** One wasm instance, loaded on first use and replaced after it fails. */
export interface Loader<T extends object> {
  /** The instance, loading it if there's none. A failed load is forgotten, so the next call tries again. */
  get(): Promise<T>;
  /** Marks `instance` as unusable and forgets it, so the next get() loads a fresh one. */
  poison(instance: T): void;
  /** Throws when `instance` was poisoned. */
  assertUsable(instance: T): void;
  isPoisoned(instance: T): boolean;
}

export function loader<T extends object>(load: () => Promise<T>): Loader<T> {
  let loaded: Promise<T> | undefined;
  let current: T | undefined;
  const poisoned = new WeakSet<T>();
  return {
    get() {
      loaded ??= load().then(
        (instance) => {
          current = instance;
          return instance;
        },
        (error: unknown) => {
          loaded = undefined;
          throw error;
        },
      );
      return loaded;
    },
    poison(instance) {
      poisoned.add(instance);
      // Forgotten only if it's still the one get() hands out, not a newer instance loaded since.
      if (current === instance) {
        current = undefined;
        loaded = undefined;
      }
    },
    assertUsable(instance) {
      if (poisoned.has(instance)) throw new HarfBuzzError("HarfBuzz failed earlier in this instance; load a new one");
    },
    isPoisoned: (instance) => poisoned.has(instance),
  };
}

/** The bytes of a base64 string, such as the one the macro in harfbuzz-wasm.ts returns. */
export function fromBase64(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** `bytes` as base64, as Node's Buffer writes it, in plain JavaScript so the Card studio can run it in a browser. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  // In slices, so String.fromCharCode never gets more arguments than an engine allows.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The C functions both wasm files export for reading a font. */
export interface HarfBuzzFace {
  readonly memory: WebAssembly.Memory;
  malloc(size: number): number;
  free(pointer: number): void;
  hb_blob_create(data: number, length: number, mode: number, userData: number, destroy: number): number;
  hb_blob_destroy(blob: number): void;
  hb_face_create(blob: number, index: number): number;
  hb_face_destroy(face: number): void;
}

const MEMORY_MODE_WRITABLE = 2;

/**
 * Copies `font` into the wasm's memory and makes a face of it. The caller destroys the face, then frees `data`, which
 * the face reads from. Throws when there's no memory for the font, having allocated nothing.
 */
export function createFace(hb: HarfBuzzFace, font: Uint8Array): { data: number; face: number } {
  const data = hb.malloc(font.byteLength);
  if (data === 0) throw new HarfBuzzError("HarfBuzz ran out of memory for the font");
  new Uint8Array(hb.memory.buffer).set(font, data);
  const blob = hb.hb_blob_create(data, font.byteLength, MEMORY_MODE_WRITABLE, 0, 0);
  const face = hb.hb_face_create(blob, 0);
  hb.hb_blob_destroy(blob);
  return { data, face };
}
