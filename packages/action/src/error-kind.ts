// How the Action names an error it didn't make: by its class only, such as " (TypeError)", never by its message, which
// could hold a URL, a path or a private name and would reach the public log.

/** " (<the error's class>)" when that's a plain word, which code sets and outside data can't; otherwise "". */
export function errorKind(error: unknown): string {
  return error instanceof Error && /^[A-Za-z]+$/.test(error.name) ? ` (${error.name})` : "";
}
