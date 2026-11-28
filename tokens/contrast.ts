// WCAG 2.x contrast between two opaque sRGB colors written as #rrggbb.

const HEX = /^#[0-9a-f]{6}$/i;

function channel(hex: string, offset: number): number {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance, from 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  if (!HEX.test(hex)) throw new Error(`Expected a #rrggbb color, got ${JSON.stringify(hex)}`);
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** Contrast ratio from 1 (identical) to 21 (black on white); the order of the two colors doesn't matter. */
export function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}
