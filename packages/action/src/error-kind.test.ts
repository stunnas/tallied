import { describe, expect, test } from "bun:test";
import { errorKind } from "./error-kind.ts";

describe("errorKind", () => {
  test("names an error by its class, never its message", () => {
    expect(errorKind(new TypeError("https://example.com/secret-app"))).toBe(" (TypeError)");
  });

  test("names nothing for a class that isn't a plain word, or a throw that isn't an Error", () => {
    const odd = new Error("x");
    odd.name = "acme/secret-app";
    expect(errorKind(odd)).toBe("");
    expect(errorKind("acme/secret-app")).toBe("");
    expect(errorKind(undefined)).toBe("");
  });
});
