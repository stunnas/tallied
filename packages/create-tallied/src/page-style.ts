// The setup pages' look, from Tallied's token file through the cards' token reader (render-cards' card/theme.ts, the
// one reader of it): Signal's role colours for light and dark (as the system is), and the shared space, radius, type
// and card scales, in rem as the dashboard has them. manifest-page.ts imports it as a Bun macro, so the bundle carries
// only the finished CSS, not the token file or the reader.

// Run only by the build-time macro, so none of render-cards reaches the bundle: never import this file at runtime.
import { CARD, colors, faceFamilies, type Mode, px, RADIUS, SPACE, STYLES } from "../../render-cards/src/card/theme.ts";

/** A px value in rem, as the dashboard writes it (16px = 1rem). */
const rem = (value: number) => `${value / 16}rem`;

/** A family name for CSS: only the characters a family name in the token file has, quoted. */
function family(name: string): string {
  if (!/^[A-Za-z0-9 -]+$/.test(name)) throw new Error(`${name} isn't a font family name the pages can carry`);
  return `'${name}'`;
}

/** The custom properties for one mode: the colour roles the pages use. */
function roles(mode: Mode): string {
  const c = colors("signal", mode);
  return [
    `--page:${c["surface.page"]}`,
    `--card:${c["surface.card"]}`,
    `--border:${c["border.subtle"]}`,
    `--text:${c["text.default"]}`,
    `--muted:${c["text.muted"]}`,
    `--accent:${c.accent}`,
    // The text on the accent: the lightest surface in light, the darkest in dark (the token file has no on-accent).
    `--on-accent:${mode === "light" ? c["surface.card"] : c["surface.page"]}`,
  ].join(";");
}

/** The pages' <style> element: a small centred card. */
export function pageStyle(): string {
  const title = STYLES.title;
  const body = STYLES.body;
  const border = `${CARD.borderWidth}px`;
  return [
    "<style>",
    `:root{color-scheme:light dark;font-family:${family(faceFamilies("signal").text)},system-ui,sans-serif;${roles("light")}}`,
    `@media (prefers-color-scheme:dark){:root{${roles("dark")}}}`,
    `body{margin:0;padding:${rem(SPACE[5])};min-height:100vh;box-sizing:border-box;display:grid;place-items:center;background:var(--page);color:var(--text)}`,
    `main{max-width:${rem(px("card.width-narrow"))};padding:${rem(SPACE[7])};background:var(--card);border:${border} solid var(--border);border-radius:${rem(RADIUS.lg)};text-align:center}`,
    `h1{font-size:${rem(title.size)};line-height:${rem(title.lineHeight)};font-weight:${title.weight};margin:0 0 ${rem(SPACE[3])}}`,
    `p{margin:${rem(SPACE[3])} 0;font-size:${rem(body.size)};line-height:${rem(body.lineHeight)};color:var(--muted)}`,
    // A transparent border, so forced-colours mode still draws the button's edge.
    `button{margin-top:${rem(SPACE[5])};font:inherit;padding:${rem(SPACE[3])} ${rem(SPACE[5])};border-radius:${rem(RADIUS.md)};border:${border} solid transparent;background:var(--accent);color:var(--on-accent);cursor:pointer}`,
    "</style>",
  ].join("");
}
