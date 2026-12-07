// A card's look from the token file: its colors for a preset and mode, its type styles, and the card's own component
// tokens. Cards can't use CSS custom properties, so every color role becomes a class with a plain value
// (`.fill-text-default`, `.stroke-border-subtle`), restated under prefers-color-scheme: dark when the card follows the
// reader's scheme, and the border's role is swapped under prefers-contrast: more.

import tokens from "../../../../tokens/tallied.tokens.json";

export type Preset = keyof typeof tokens.theme;
export type Mode = "light" | "dark";
/** A card's modes: fixed light or dark, or following the reader's color scheme. */
export const CARD_MODES = ["auto", "light", "dark"] as const satisfies readonly (Mode | "auto")[];
export type CardMode = (typeof CARD_MODES)[number];

export const PRESETS = Object.keys(tokens.theme) as Preset[];

/** Every color role a preset sets, as the token file names them. */
export const COLOR_ROLES = [
  "surface.page",
  "surface.card",
  "border.subtle",
  "text.default",
  "text.muted",
  "accent",
  "accent-soft",
  "accent-ink",
  "play",
  "chart.1",
  "chart.2",
  "chart.3",
  "chart.4",
  "chart.5",
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

type Json = Record<string, unknown>;
const at = (root: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((node, key) => (node as Json | undefined)?.[key], root);

/** The preset's color for each role in a mode, as #rrggbb. */
export function colors(preset: Preset, mode: Mode): Record<ColorRole, string> {
  const out = {} as Record<ColorRole, string>;
  for (const role of COLOR_ROLES) {
    const hex = at(tokens.theme[preset], `${mode}.color.${role}.$value.hex`);
    if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${preset} ${mode} has no ${role}`);
    out[role] = hex;
  }
  return out;
}

/** A role's class-name form: "text.default" → "text-default". */
export const slug = (role: ColorRole) => role.replace(".", "-");

/** The value at a dot path in the token file, such as "dashboard.$extensions", for a reader with its own checks. */
export const tokenValue = (path: string): unknown => at(tokens, path);

/** The px value of a dimension token, following aliases such as "{space.6}". */
export function px(path: string): number {
  let value = at(tokens, `${path}.$value`);
  for (let hops = 0; typeof value === "string" && hops < 4; hops++) {
    value = at(tokens, `${value.replace(/^\{|\}$/g, "")}.$value`);
  }
  const { value: n, unit } = (value ?? {}) as { value?: unknown; unit?: unknown };
  if (typeof n !== "number" || unit !== "px") throw new Error(`${path} isn't a px dimension`);
  return n;
}

/** A token group's $extensions, read whole, since its keys ("tallied.border") hold dots. */
export function tokenExtensions(path: string): Readonly<Record<string, unknown>> {
  const value = at(tokens, `${path}.$extensions`);
  if (typeof value !== "object" || value === null) throw new Error(`${path} has no $extensions`);
  return value as Readonly<Record<string, unknown>>;
}

/** `value` as a #rrggbb color; `where` names it in the error. */
export function hexColor(where: string, value: unknown): string {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${where} isn't a #rrggbb color`);
  return value;
}

/** `value` as one of the color roles; `where` names it in the error. */
export function colorRole(where: string, value: unknown): ColorRole {
  if (typeof value !== "string" || !(COLOR_ROLES as readonly string[]).includes(value)) {
    throw new Error(`${where} isn't a color role`);
  }
  return value as ColorRole;
}

/** A color token's #rrggbb, following an alias such as "{theme.signal.light.color.accent}". */
export function tokenColor(path: string): string {
  let value = at(tokens, `${path}.$value`);
  for (let hops = 0; typeof value === "string" && hops < 4; hops++) {
    value = at(tokens, `${value.replace(/^\{|\}$/g, "")}.$value`);
  }
  return hexColor(path, (value as { hex?: unknown } | undefined)?.hex);
}

const role = (name: string): ColorRole => colorRole(`card's ${name}`, tokenExtensions("card")[name]);

/** The space scale's steps, in px: SPACE[4] is space.4. */
export const SPACE: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10, number>> = {
  1: px("space.1"),
  2: px("space.2"),
  3: px("space.3"),
  4: px("space.4"),
  5: px("space.5"),
  6: px("space.6"),
  7: px("space.7"),
  8: px("space.8"),
  9: px("space.9"),
  10: px("space.10"),
};

/** The radius scale, in px. */
export const RADIUS = { sm: px("radius.sm"), md: px("radius.md"), lg: px("radius.lg"), full: px("radius.full") };

/**
 * The card's component tokens, in px, and the color roles its border takes, normally and under more contrast. `radius`
 * is the Signal layout's; the other layouts' are `radii`. The border's width is also the hairline rules' inside a card.
 */
export const CARD = {
  widths: { narrow: px("card.width-narrow"), wide: px("card.width-wide") },
  padding: px("card.padding"),
  radius: px("card.radius"),
  radii: { instrument: px("card.radius-instrument"), ledger: px("card.radius-ledger") },
  borderWidth: px("card.border-width"),
  ruleHeavy: px("card.rule-heavy-width"),
  border: role("tallied.border"),
  borderContrast: role("tallied.border-contrast"),
};

export const TYPE_STYLES = [
  "hero-figure",
  "heading",
  "title",
  "body",
  "label",
  "caption",
  "figure",
  "figure-large",
  "label-mono",
] as const;
export type TypeStyle = (typeof TYPE_STYLES)[number];
/** Which of a preset's faces a type style takes: display, text or mono (the token file's tallied.faceRoles). */
export type FaceRole = "display" | "text" | "mono";

export interface StyleMetrics {
  readonly role: FaceRole;
  readonly size: number;
  readonly lineHeight: number;
  readonly weight: number;
  readonly letterSpacing: number;
}

const FAMILY_ROLE: Record<string, FaceRole> = {
  "{font.family.display}": "display",
  "{font.family.sans}": "text",
  "{font.family.mono}": "mono",
};

/** The face role a font-family token at `path` names: {font.family.display} is display, sans text, mono mono. */
export function faceRoleOf(path: string): FaceRole {
  const family = at(tokens, `${path}.$value`);
  const role = typeof family === "string" ? FAMILY_ROLE[family] : undefined;
  if (role === undefined) throw new Error(`${path} isn't the display, sans or mono family`);
  return role;
}

/** Each face role's family token name: display, sans and mono, as font.family names them. */
export const FAMILY_TOKEN: Readonly<Record<FaceRole, string>> = { display: "display", text: "sans", mono: "mono" };

/** Each type style's face role, size, line height, weight and letter spacing, in px. */
export const STYLES = Object.fromEntries(
  TYPE_STYLES.map((style) => {
    const family = at(tokens.type, `${style}.font-family.$value`);
    const role = typeof family === "string" ? FAMILY_ROLE[family] : undefined;
    if (role === undefined) throw new Error(`type.${style} has no display, sans or mono family`);
    const weight = at(tokens.type, `${style}.font-weight.$value`);
    if (typeof weight !== "number") throw new Error(`type.${style} has no weight`);
    const spacing = at(tokens.type, `${style}.letter-spacing`) === undefined ? 0 : px(`type.${style}.letter-spacing`);
    const metrics: StyleMetrics = {
      role,
      size: px(`type.${style}.font-size`),
      lineHeight: px(`type.${style}.line-height`),
      weight,
      letterSpacing: spacing,
    };
    return [style, metrics];
  }),
) as Record<TypeStyle, StyleMetrics>;

/** The family a preset puts in each face role. */
export function faceFamilies(preset: Preset): Record<FaceRole, string> {
  const roles = tokens.theme[preset].$extensions["tallied.faceRoles"];
  return { display: roles.display, text: roles.text, mono: roles.mono };
}

/**
 * The color for a logo whose owner allows it only in black or white (cards/language-logos.ts), in each mode, from the
 * card's tallied.mono-logo token: black on light, white on dark, exactly, whatever the preset's text colors are.
 */
export const MONO_LOGO: Readonly<Record<Mode, string>> = (() => {
  const value = tokenExtensions("card")["tallied.mono-logo"] as Readonly<Record<string, unknown>> | undefined;
  return {
    light: hexColor("card's mono-logo light", value?.light),
    dark: hexColor("card's mono-logo dark", value?.dark),
  };
})();

function colorRules(values: Record<ColorRole, string>, mode: Mode): string {
  const roles = COLOR_ROLES.map(
    (role) => `.fill-${slug(role)}{fill:${values[role]}}.stroke-${slug(role)}{stroke:${values[role]}}`,
  ).join("");
  return `${roles}.fill-mono-logo{fill:${MONO_LOGO[mode]}}`;
}

/** A color class a card adds beside the roles: `.fill-<name>`, with its value in each mode it's shown in. */
export interface ExtraColor {
  readonly name: string;
  readonly values: Readonly<Record<Mode, string>>;
}

/** The extra classes' rules for a mode; refuses a name or value that isn't plain, whatever made them. */
function extraRules(extras: readonly ExtraColor[], mode: Mode): string {
  return extras
    .map((e) => {
      const value = e.values[mode];
      if (!/^[a-z0-9-]+$/.test(e.name)) throw new Error(`"${e.name}" isn't a plain class name`);
      if (value === undefined || !/^#[0-9a-f]{6}$/.test(value)) throw new Error(`${e.name} has no #rrggbb for ${mode}`);
      return `.fill-${e.name}{fill:${value}}`;
    })
    .join("");
}

/**
 * The color classes for a preset and mode, and the card's own `extras` (such as each language's color). "auto" writes
 * the light values, then the dark ones under prefers-color-scheme: dark. The card's border (`rect.card-border`, more specific than the color classes, so the
 * order of the rules doesn't decide it) takes CARD.border, and CARD.borderContrast under prefers-contrast: more.
 */
export function themeCss(preset: Preset, mode: CardMode, extras: readonly ExtraColor[] = []): string {
  const border = (values: Record<ColorRole, string>) => `rect.card-border{stroke:${values[CARD.border]}}`;
  const contrast = (values: Record<ColorRole, string>) => `rect.card-border{stroke:${values[CARD.borderContrast]}}`;
  if (mode !== "auto") {
    const values = colors(preset, mode);
    return `${colorRules(values, mode)}${extraRules(extras, mode)}${border(values)}@media (prefers-contrast: more){${contrast(values)}}`;
  }
  // A logo kept to one scheme (cards/shared/languages.tsx's mark) is drawn twice on auto, each under the scheme it suits.
  const schemes =
    ".only-dark{display:none}@media (prefers-color-scheme: dark){.only-light{display:none}.only-dark{display:inline}}";
  const light = colors(preset, "light");
  const dark = colors(preset, "dark");
  return (
    `${colorRules(light, "light")}${extraRules(extras, "light")}${border(light)}` +
    `@media (prefers-color-scheme: dark){${colorRules(dark, "dark")}${extraRules(extras, "dark")}${border(dark)}}` +
    schemes +
    `@media (prefers-contrast: more){${contrast(light)}}` +
    `@media (prefers-color-scheme: dark) and (prefers-contrast: more){${contrast(dark)}}`
  );
}
