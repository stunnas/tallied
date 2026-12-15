// The setup pages' look, from Tallied's token file: Signal's role colours for light and dark (as the system is), and the
// shared space, radius, type and card scales, in rem as the dashboard has them. manifest-page.ts imports it as a Bun
// macro, so the bundle carries only the finished CSS, not the whole token file.

import tokens from "../../../tokens/tallied.tokens.json";

type Json = Record<string, unknown>;
const at = (path: string): unknown =>
  path.split(".").reduce<unknown>((node, key) => (node as Json | undefined)?.[key], tokens);

/** A token's value, following one alias ("{space.6}") to what it names. */
function value(path: string): unknown {
  const found = at(`${path}.$value`);
  return typeof found === "string" && found.startsWith("{") ? at(`${found.slice(1, -1)}.$value`) : found;
}

/** A px token in rem, as the dashboard writes it (16px = 1rem). */
function rem(path: string): string {
  const found = value(path) as { value?: unknown; unit?: unknown } | undefined;
  if (typeof found?.value !== "number" || found.unit !== "px") throw new Error(`${path} isn't a px token`);
  return `${found.value / 16}rem`;
}

function px(path: string): string {
  const found = value(path) as { value?: unknown; unit?: unknown } | undefined;
  if (typeof found?.value !== "number" || found.unit !== "px") throw new Error(`${path} isn't a px token`);
  return `${found.value}px`;
}

function colour(mode: "light" | "dark", role: string): string {
  const hex = at(`theme.signal.${mode}.color.${role}.$value.hex`);
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Signal ${mode} ${role} has no colour`);
  return hex;
}

function family(path: string): string {
  const names = value(path);
  if (!Array.isArray(names)) throw new Error(`${path} isn't a font list`);
  return names.map((name) => (/^[a-z-]+$/.test(String(name)) ? String(name) : `'${String(name)}'`)).join(",");
}

/** The custom properties for one mode: the colour roles the pages use. */
function roles(mode: "light" | "dark"): string {
  return [
    `--page:${colour(mode, "surface.page")}`,
    `--card:${colour(mode, "surface.card")}`,
    `--border:${colour(mode, "border.subtle")}`,
    `--text:${colour(mode, "text.default")}`,
    `--muted:${colour(mode, "text.muted")}`,
    `--accent:${colour(mode, "accent")}`,
    // The text on the accent: the lightest surface in light, the darkest in dark.
    `--on-accent:${colour(mode, mode === "light" ? "surface.card" : "surface.page")}`,
  ].join(";");
}

/** The pages' <style> element: a small centred card. */
export function pageStyle(): string {
  return [
    "<style>",
    `:root{color-scheme:light dark;font-family:${family("font.family.sans")};${roles("light")}}`,
    `@media (prefers-color-scheme:dark){:root{${roles("dark")}}}`,
    `body{margin:0;padding:${rem("space.5")};min-height:100vh;box-sizing:border-box;display:grid;place-items:center;background:var(--page);color:var(--text)}`,
    `main{max-width:${rem("card.width-narrow")};padding:${rem("space.7")};background:var(--card);border:${px("card.border-width")} solid var(--border);border-radius:${rem("radius.lg")};text-align:center}`,
    `h1{font-size:${rem("type.title.font-size")};line-height:${rem("type.title.line-height")};font-weight:${String(value("type.title.font-weight"))};margin:0 0 ${rem("space.3")}}`,
    `p{margin:${rem("space.3")} 0;font-size:${rem("type.body.font-size")};line-height:${rem("type.body.line-height")};color:var(--muted)}`,
    // A transparent border, so forced-colours mode still draws the button's edge.
    `button{margin-top:${rem("space.5")};font:inherit;padding:${rem("space.3")} ${rem("space.5")};border-radius:${rem("radius.md")};border:${px("card.border-width")} solid transparent;background:var(--accent);color:var(--on-accent);cursor:pointer}`,
    "</style>",
  ].join("");
}
