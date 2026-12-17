import { expect, test } from "bun:test";
import { easeOf } from "./glide.ts";

test("eases by the motion token's cubic-bezier, from 0 to 1, rising throughout", () => {
  const ease = easeOf("cubic-bezier(0.2, 0, 0, 1)");
  expect(ease(0)).toBe(0);
  expect(ease(1)).toBe(1);
  // ease.standard starts slowly and is most of the way there by half time.
  expect(ease(0.5)).toBeGreaterThan(0.75);
  let last = 0;
  for (let i = 1; i <= 20; i++) {
    const now = ease(i / 20);
    expect(now).toBeGreaterThanOrEqual(last);
    last = now;
  }
});

test("is linear for anything that isn't a cubic-bezier", () => {
  expect(easeOf("")(0.3)).toBe(0.3);
  expect(easeOf("cubic-bezier(a, b)")(0.6)).toBe(0.6);
});
