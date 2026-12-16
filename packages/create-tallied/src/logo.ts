// The Apps' logos, drawn as PNGs for their pages on GitHub. GitHub takes an App's logo only as an upload on its
// settings page (no manifest field or API sets it), so the setup command draws each one, saves it, and says where to
// upload it. Both are the Tallied mark, from the dashboard's own geometry (dashboard/src/mark.ts) in its colors; the
// sign-in App's adds a key badge at its top right, so the two tell apart in a list: a white disc ringed in the square's
// color, with a keyhole in it.
//
// Each shape is drawn by its signed distance, in view-box units, so its edges are smoothed without a library: a pixel's
// coverage is how far inside the edge its center is, over one pixel's width. Shapes are painted in the mark's order
// (the square, the t and the tallies, the strike, the stop, then the badge), each over the last, and the result is
// written as an RGBA PNG with node:zlib.
import { deflateSync } from "node:zlib";
import { MARK } from "../../dashboard/src/mark.ts";
import { logoColors } from "./logo-colors.ts" with { type: "macro" };

/** Which App the logo is for. */
export type LogoKind = "run" | "sign-in";

/** The PNGs' size, in pixels: past GitHub's 200 by 200 minimum, and sharp on its larger views. */
export const LOGO_SIZE = 512;

const COLORS = logoColors();

type Point = readonly [number, number];
type Rgb = readonly [number, number, number];
/** A shape: its signed distance from a point, negative inside, in view-box units. */
type Shape = (x: number, y: number) => number;

const rgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const distance = (x: number, y: number, [px, py]: Point) => Math.hypot(x - px, y - py);

/** A line from a to b with round caps, `width` wide. */
function capsule(a: Point, b: Point, width: number): Shape {
  const [ax, ay] = a;
  const dx = b[0] - ax;
  const dy = b[1] - ay;
  const length = dx * dx + dy * dy;
  return (x, y) => {
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
    return Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) - width / 2;
  };
}

const disc =
  (center: Point, r: number): Shape =>
  (x, y) =>
    distance(x, y, center) - r;

/** A square with rounded corners, from (x0, y0), `size` wide. */
function roundedSquare(x0: number, y0: number, size: number, radius: number): Shape {
  const half = size / 2;
  const cx = x0 + half;
  const cy = y0 + half;
  return (x, y) => {
    const qx = Math.abs(x - cx) - half + radius;
    const qy = Math.abs(y - cy) - half + radius;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  };
}

/** A convex polygon, its corners in order: the farthest of its edges' lines, which is exact inside and on its edges. */
function convex(corners: readonly Point[]): Shape {
  const edges = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length] ?? a;
    const nx = b[1] - a[1];
    const ny = a[0] - b[0];
    const n = Math.hypot(nx, ny);
    return { a, nx: nx / n, ny: ny / n };
  });
  // Corners clockwise on screen (y down) give outward normals; the sign is fixed by the polygon's own center.
  const cx = corners.reduce((s, [x]) => s + x, 0) / corners.length;
  const cy = corners.reduce((s, [, y]) => s + y, 0) / corners.length;
  const flip = edges.every((e) => (cx - e.a[0]) * e.nx + (cy - e.a[1]) * e.ny < 0) ? 1 : -1;
  return (x, y) => Math.max(...edges.map((e) => flip * ((x - e.a[0]) * e.nx + (y - e.a[1]) * e.ny)));
}

/**
 * The t: a stroke down, a quarter turn to the right and a short run along. Read from the mark's own path, which has
 * that one shape: a different path stops here rather than drawing something else.
 */
export function tShape(d: string, width: number): Shape {
  const n = "(\\d+(?:\\.\\d+)?|\\.\\d+)";
  const match = new RegExp(`^M${n} ${n}v${n}a${n} ${n} 0 0 0 ${n} ${n}h${n}$`).exec(d);
  const [x, y, down, rx, ry, dx, dy, along] = (match?.slice(1) ?? []).map(Number);
  if (
    x === undefined ||
    y === undefined ||
    down === undefined ||
    rx === undefined ||
    along === undefined ||
    rx !== ry ||
    dx !== rx ||
    dy !== rx
  )
    throw new Error(`The mark's t isn't the stroke, quarter turn and run the logo draws: ${d}`);
  const r = rx;
  const turnStart: Point = [x, y + down];
  const center: Point = [x + r, y + down];
  const turnEnd: Point = [x + r, y + down + r];
  const stem = capsule([x, y], turnStart, width);
  const run = capsule(turnEnd, [x + r + along, y + down + r], width);
  const turn: Shape = (px, py) =>
    // On the quarter between the stem and the run (left of and below the center): its distance from the circle;
    // elsewhere, from the nearer end.
    (px <= center[0] && py >= center[1]
      ? Math.abs(distance(px, py, center) - r)
      : Math.min(distance(px, py, turnStart), distance(px, py, turnEnd))) -
    width / 2;
  return (px, py) => Math.min(stem(px, py), turn(px, py), run(px, py));
}

/**
 * The sign-in App's key badge, in the view box: a disc of `r` at `center` ringed `ring` wide (on its edge, half in and
 * half out), and in it a keyhole: a round top and a foot widening downward. The chosen design's disc was r 11; at 9.5
 * its ring clears the strike's round end and stays inside the square's corner.
 */
export const BADGE = {
  center: [51, 13] as Point,
  r: 9.5,
  ring: 2.5,
  keyhole: {
    top: [51, 11] as Point,
    r: 3,
    foot: [
      [49.6, 12.5],
      [52.4, 12.5],
      [53.2, 18],
      [48.8, 18],
    ] as readonly Point[],
  },
} as const;

/** The shapes to paint, in order, each with its color. */
function layers(kind: LogoKind): readonly { readonly shape: Shape; readonly color: Rgb }[] {
  const square = rgb(COLORS.square);
  const stroke = rgb(COLORS.stroke);
  const strike = rgb(COLORS.strike);
  const { square: box, tallies, strike: line, stop } = MARK;
  const [sx, sy, ex, ey] = line.line;
  const mark = [
    { shape: roundedSquare(box.x, box.y, box.size, box.radius), color: square },
    { shape: tShape(MARK.stroke.d, MARK.stroke.width), color: stroke },
    ...tallies.lines.map(([x1, y1, x2, y2]) => ({ shape: capsule([x1, y1], [x2, y2], tallies.width), color: stroke })),
    { shape: capsule([sx, sy], [ex, ey], line.width), color: strike },
    { shape: disc([stop.cx, stop.cy], stop.r), color: strike },
  ];
  if (kind === "run") return mark;
  const { center, r, ring, keyhole } = BADGE;
  return [
    ...mark,
    { shape: disc(center, r + ring / 2), color: square },
    { shape: disc(center, r - ring / 2), color: stroke },
    { shape: disc(keyhole.top, keyhole.r), color: square },
    { shape: convex(keyhole.foot), color: square },
  ];
}

/** The logo's pixels, `size` by `size`, as RGBA rows. */
export function logoPixels(kind: LogoKind, size = LOGO_SIZE): Uint8Array {
  const scale = 64 / size;
  const pixels = new Uint8Array(size * size * 4);
  const paint = layers(kind);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      // The pixel's center in view-box units.
      const x = (col + 0.5) * scale;
      const y = (row + 0.5) * scale;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const { shape, color } of paint) {
        const cover = Math.max(0, Math.min(1, 0.5 - shape(x, y) / scale));
        if (cover === 0) continue;
        // Over: this layer's color at its coverage, on what's below (premultiplied).
        r = color[0] * cover + r * (1 - cover);
        g = color[1] * cover + g * (1 - cover);
        b = color[2] * cover + b * (1 - cover);
        a = cover + a * (1 - cover);
      }
      const i = (row * size + col) * 4;
      pixels[i] = a === 0 ? 0 : Math.round(r / a);
      pixels[i + 1] = a === 0 ? 0 : Math.round(g / a);
      pixels[i + 2] = a === 0 ? 0 : Math.round(b / a);
      pixels[i + 3] = Math.round(a * 255);
    }
  }
  return pixels;
}

// Its own CRC-32 rather than zlib's crc32, which Node has only from 22.2: the command runs on any Node 22.
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A PNG chunk: its length, type, data and the CRC of type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** RGBA pixels, `size` by `size`, as a PNG file. */
export function encodePng(pixels: Uint8Array, size: number): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits a channel, RGBA, deflate, adaptive filtering, not interlaced
  // Each row starts with its filter type: 0, none.
  const raw = new Uint8Array(size * (size * 4 + 1));
  for (let row = 0; row < size; row++)
    raw.set(pixels.subarray(row * size * 4, (row + 1) * size * 4), row * (size * 4 + 1) + 1);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The App's logo as a PNG, LOGO_SIZE square. */
export function logoPng(kind: LogoKind): Uint8Array {
  return encodePng(logoPixels(kind), LOGO_SIZE);
}
