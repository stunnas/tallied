import { describe, expect, test } from "bun:test";
import { HarfBuzzAbort, HarfBuzzError, isTrap, loader } from "./harfbuzz-instance.ts";

// Stand-in instances: the loader only cares about identity, so plain objects do.
const counting = () => {
  let loads = 0;
  return { load: async () => ({ n: ++loads }), loads: () => loads };
};

describe("the loader", () => {
  test("loads once, however many times it's asked", async () => {
    const source = counting();
    const instances = loader(source.load);
    expect(await instances.get()).toBe(await instances.get());
    expect(source.loads()).toBe(1);
  });

  test("forgets a failed load, so the next get() tries again", async () => {
    let attempt = 0;
    const instances = loader(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("first load fails");
      return { attempt };
    });
    await expect(instances.get()).rejects.toThrow("first load fails");
    expect(await instances.get()).toEqual({ attempt: 2 });
  });

  test("a poisoned instance is refused and replaced by a fresh one", async () => {
    const source = counting();
    const instances = loader(source.load);
    const first = await instances.get();
    instances.assertUsable(first);
    expect(instances.isPoisoned(first)).toBe(false);
    instances.poison(first);
    expect(instances.isPoisoned(first)).toBe(true);
    expect(() => instances.assertUsable(first)).toThrow(HarfBuzzError);
    const second = await instances.get();
    expect(second).not.toBe(first);
    expect(source.loads()).toBe(2);
  });

  test("poisoning an old instance doesn't drop a newer one", async () => {
    const source = counting();
    const instances = loader(source.load);
    const first = await instances.get();
    instances.poison(first);
    const second = await instances.get();
    instances.poison(first);
    expect(await instances.get()).toBe(second);
    expect(source.loads()).toBe(2);
  });
});

describe("what counts as a trap", () => {
  test("anything but the code's own HarfBuzzError leaves the instance unknown", () => {
    expect(isTrap(new WebAssembly.RuntimeError("unreachable"))).toBe(true);
    expect(isTrap(new HarfBuzzAbort("aborted"))).toBe(true);
    expect(isTrap(new RangeError("Maximum call stack size exceeded"))).toBe(true);
    expect(isTrap(new HarfBuzzError("ran out of memory"))).toBe(false);
  });
});
