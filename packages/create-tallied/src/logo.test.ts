import { describe, expect, test } from "bun:test";
import { crc32, inflateSync } from "node:zlib";
import { tokenColor } from "../../render-cards/src/card/theme.ts";
import { encodePng, LOGO_SIZE, logoPixels, logoPng, tShape } from "./logo.ts";

/**
 * A PNG's size and its pixels, read back the way a viewer would: each chunk's CRC checked with zlib's own (not logo.ts's),
 * IDAT inflated, filters undone (0).
 */
function decode(png: Uint8Array) {
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const types: string[] = [];
  let size = 0;
  let data = new Uint8Array(0);
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const type = new TextDecoder().decode(png.subarray(at + 4, at + 8));
    const body = png.subarray(at + 8, at + 8 + length);
    expect([type, view.getUint32(at + 8 + length)]).toEqual([type, crc32(png.subarray(at + 4, at + 8 + length))]);
    types.push(type);
    if (type === "IHDR") {
      size = view.getUint32(at + 8);
      expect(view.getUint32(at + 12)).toBe(size);
      expect([...body.subarray(8)]).toEqual([8, 6, 0, 0, 0]);
    }
    if (type === "IDAT") data = new Uint8Array(inflateSync(body));
    at += 12 + length;
  }
  expect(types).toEqual(["IHDR", "IDAT", "IEND"]);
  const pixel = (x: number, y: number) => {
    const row = y * (size * 4 + 1);
    expect(data[row]).toBe(0);
    const i = row + 1 + x * 4;
    return [...data.subarray(i, i + 4)];
  };
  return { size, pixel };
}

const hex = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
/** The pixel at a point of the 64 by 64 view box. */
const at = (png: ReturnType<typeof decode>, x: number, y: number) =>
  png.pixel(Math.floor((x / 64) * png.size), Math.floor((y / 64) * png.size));

describe("the Apps' logos", () => {
  // The token file's colors, read here directly: the pixels below show the drawing uses them.
  const square = [...hex(tokenColor("dashboard.mark-square")), 255];
  const stroke = [...hex(tokenColor("dashboard.mark-stroke")), 255];
  const strike = [...hex(tokenColor("dashboard.mark-strike")), 255];

  test("are PNGs GitHub takes: square, at least 200 px, under 1 MB", () => {
    for (const kind of ["run", "sign-in"] as const) {
      const png = logoPng(kind);
      expect(png.length).toBeLessThan(1_000_000);
      expect(decode(png).size).toBe(LOGO_SIZE);
      expect(LOGO_SIZE).toBeGreaterThanOrEqual(200);
    }
  });

  test("draw the mark: the square with round corners, the tallies, the t, the strike over them and the stop", () => {
    const png = decode(logoPng("run"));
    expect(at(png, 0.5, 0.5)[3]).toBe(0);
    expect(at(png, 5, 32)).toEqual(square);
    expect(at(png, 14.98, 20)).toEqual(stroke);
    expect(at(png, 34.22, 20)).toEqual(stroke);
    // The t's quarter turn, on its circle between the stem and the run, and nowhere else on that circle.
    expect(at(png, 40.88 - 6.66 * Math.SQRT1_2, 37.92 + 6.66 * Math.SQRT1_2)).toEqual(stroke);
    expect(at(png, 40.88 + 6.66 * Math.SQRT1_2, 37.92 - 6.66 * Math.SQRT1_2)).toEqual(square);
    expect(at(png, 21.27, 35.97)).toEqual(strike);
    expect(at(png, 49.02, 42.73)).toEqual(strike);
    // No badge on the run App's.
    expect(at(png, 51, 4)).toEqual(square);
  });

  test("the sign-in App's adds the key badge at the top right: a white disc with a keyhole", () => {
    const png = decode(logoPng("sign-in"));
    expect(at(png, 51, 6)).toEqual(stroke);
    expect(at(png, 51, 11)).toEqual(square);
    expect(at(png, 51, 16)).toEqual(square);
    // The disc stops inside its ring, in the square's color.
    expect(at(png, 51 + 9.5, 13)).toEqual(square);
    // The mark around the badge is the run App's: the strike's round end is whole.
    expect(at(png, 14.98, 20)).toEqual(stroke);
    expect(at(png, 44.58, 22.9)).toEqual(strike);
    // Nearer the badge too, where the gap between them is narrowest.
    expect(at(png, 45.6, 22.8)).toEqual(strike);
    expect(at(decode(logoPng("run")), 44.58, 22.9)).toEqual(strike);
  });

  test("smooth their edges: a pixel across one is partly covered", () => {
    const pixels = logoPixels("run", 64);
    // Row 0's first pixel is beyond the corner's curve, its middle one inside the square's top edge.
    expect(pixels[3]).toBe(0);
    const alphas = Array.from({ length: 64 }, (_, col) => pixels[col * 4 + 3] ?? 0);
    expect(alphas.some((a) => a > 0 && a < 255)).toBe(true);
    expect(alphas[32]).toBe(255);
  });

  test("end with the standard IEND chunk, CRC included", () => {
    expect([...logoPng("run").subarray(-12)]).toEqual([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  });

  test("encode any pixels as a PNG that reads back the same", () => {
    const pixels = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0, 10, 20, 30, 40]);
    const png = decode(encodePng(pixels, 2));
    expect([png.pixel(0, 0), png.pixel(1, 0), png.pixel(0, 1), png.pixel(1, 1)]).toEqual([
      [255, 0, 0, 255],
      [0, 255, 0, 128],
      [0, 0, 255, 0],
      [10, 20, 30, 40],
    ]);
  });

  test("refuse a t the logo doesn't know how to draw, rather than drawing something else", () => {
    expect(() => tShape("M34.22 15.72v22.2a6.66 6.66 0 0 0 6.66 6.66h.74", 3.7)).not.toThrow();
    expect(() => tShape("M34.22 15.72v22.2a6.66 6.66 0 0 1 6.66 6.66h.74", 3.7)).toThrow("The mark's t");
    expect(() => tShape("M34.22 15.72v22.2a6 7 0 0 0 6 7h.74", 3.7)).toThrow("The mark's t");
    expect(() => tShape("M1 1h2", 3.7)).toThrow("The mark's t");
  });
});
