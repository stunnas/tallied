// Shape waves, Tallied's own background behind the dashboard: a grid of small circles, squares and triangles that swell
// and brighten as two slow waves roll across them, in the colors it's given (the studio's chosen preset's, or the
// published look's). Plain WebGL2, one fragment shader over the whole canvas, at most BACKDROP_FPS frames a second and
// one device pixel per CSS pixel. It draws only while the tab is visible, and with reduced motion it draws one still
// frame. The waves' speeds and the shapes' sizes in the shader are its shape, not the page's timing. Written for Tallied; the idea of a shape field on waves is React Bits' Shape Waves, whose
// code it doesn't use.
import { useEffect, useRef } from "react";

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
uniform float cell;
uniform vec3 colorA;
uniform vec3 colorB;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Distance to a shape of radius r, centred at the origin: 0 a circle, 1 a square, 2 a triangle.
float shape(vec2 p, float r, float kind) {
  if (kind < 1.0) return length(p) - r;
  if (kind < 2.0) { vec2 d = abs(p) - vec2(r * 0.85); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  vec2 q = vec2(abs(p.x), p.y + r * 0.3);
  return max(q.x * 0.866 + q.y * 0.5, -q.y) - r * 0.5;
}

void main() {
  vec2 at = gl_FragCoord.xy / cell;
  vec2 id = floor(at);
  vec2 local = fract(at) - 0.5;
  float n = hash(id);
  // Two waves rolling across the grid at different angles and speeds; where they meet, shapes swell most.
  float wave = 0.5 + 0.5 * sin(id.x * 0.32 + id.y * 0.18 - time * 0.9);
  wave *= 0.6 + 0.4 * sin(id.x * 0.11 - id.y * 0.27 + time * 0.55 + n * 1.5);
  float r = mix(0.06, 0.36, wave);
  float d = shape(local, r, floor(n * 3.0));
  float edge = 1.5 / cell;
  float alpha = (1.0 - smoothstep(0.0, edge, d)) * mix(0.12, 0.85, wave);
  vec3 tone = mix(colorA, colorB, smoothstep(0.55, 0.95, fract(n * 7.0)) * wave);
  color = vec4(tone * alpha, alpha);
}`;

/** A #rrggbb color as three 0 to 1 channels. */
const channels = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16) / 255,
  Number.parseInt(hex.slice(3, 5), 16) / 255,
  Number.parseInt(hex.slice(5, 7), 16) / 255,
];

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (shader === null) throw new Error("a WebGL shader couldn't be made");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
  return shader;
}

export default function ShapeWaves({
  color,
  accent,
  cell = SHAPE_WAVES_CELL,
}: {
  /** The shapes' main color, as #rrggbb. */
  readonly color: string;
  /** The color the brightest shapes take, as #rrggbb. */
  readonly accent: string;
  /** The grid's cell, in CSS px. */
  readonly cell?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const colors = useRef({ color, accent });
  colors.current = { color, accent };
  // Draws a frame now: the still frame, with reduced motion, has to be drawn again when the colors change.
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    const element = canvas.current;
    const gl = element?.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
    if (element === null || element === undefined || gl === null || gl === undefined) return;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program");
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook
    gl.useProgram(program);
    // One triangle that covers the canvas.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const [size, time, cellAt, colorA, colorB] = ["size", "time", "cell", "colorA", "colorB"].map(at);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // One device pixel per CSS pixel, as the other backgrounds draw: soft shapes don't need more.
    const resize = () => {
      element.width = element.clientWidth;
      element.height = element.clientHeight;
      gl.viewport(0, 0, element.width, element.height);
    };
    const draw = (now: number) => {
      gl.uniform2f(size ?? null, element.width, element.height);
      gl.uniform1f(time ?? null, still ? 12 : now / 1000);
      gl.uniform1f(cellAt ?? null, cell);
      gl.uniform3f(colorA ?? null, ...channels(colors.current.color));
      gl.uniform3f(colorB ?? null, ...channels(colors.current.accent));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let frame = 0;
    let onScreen = true;
    // At most BACKDROP_FPS frames a second: a frame comes round every refresh, and is drawn once enough time has passed.
    let last = Number.NEGATIVE_INFINITY;
    const loop = (now: number) => {
      // A millisecond's grace, so a refresh that comes a hair early still draws, rather than skipping to the next.
      if (now - last >= 1000 / BACKDROP_FPS - 1) {
        last = now;
        draw(now);
      }
      frame = still || !onScreen || document.hidden ? 0 : requestAnimationFrame(loop);
    };
    const wake = () => {
      if (frame === 0) frame = requestAnimationFrame(loop);
    };
    const sizes = new ResizeObserver(() => {
      resize();
      wake();
    });
    const visible = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      if (onScreen) wake();
    });
    redraw.current = () => (still ? draw(0) : wake());
    sizes.observe(element);
    visible.observe(element);
    document.addEventListener("visibilitychange", wake);
    resize();
    wake();
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      visible.disconnect();
      document.removeEventListener("visibilitychange", wake);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [cell]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the colors are when this runs; draw reads them from a ref
  useEffect(() => redraw.current(), [color, accent]);

  // Pictures only: BackdropLayer's wrapper (backdrop-layer.tsx), which holds it, is aria-hidden.
  return <canvas ref={canvas} className="block h-full w-full" />;
}
