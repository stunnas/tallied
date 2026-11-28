// Checks for the token file's shape, shared by its tests: walking groups and tokens, and validating each value
// for its type in the W3C Design Tokens Format.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Group = { [key: string]: Json };
export type Token = { path: string; type: string | undefined; value: Json };

const ALIAS = /^\{([^{}]+)\}$/;

/** The path an alias such as {font.family.sans} points at, or undefined if the value isn't an alias. */
export function aliasTarget(value: Json | undefined): string | undefined {
  return typeof value === "string" ? ALIAS.exec(value)?.[1] : undefined;
}

export function isGroup(value: Json | undefined): value is Group {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function childKeys(node: Group): string[] {
  return Object.keys(node).filter((key) => !key.startsWith("$"));
}

export function at(root: Group, path: string): Json | undefined {
  let node: Json | undefined = root;
  for (const key of path.split(".")) node = isGroup(node) ? node[key] : undefined;
  return node;
}

export function group(root: Group, path: string): Group {
  const node = at(root, path);
  if (!isGroup(node)) throw new Error(`${path} is not a group`);
  return node;
}

export function hexAt(root: Group, path: string): string {
  const value = group(root, path).$value;
  const hex = isGroup(value) ? value.hex : undefined;
  if (typeof hex !== "string") throw new Error(`${path} has no hex color value`);
  return hex;
}

/** Every group key in the file, with its dotted path, so names can be checked one by one. */
export function allKeys(root: Group): { path: string; key: string }[] {
  const found: { path: string; key: string }[] = [];
  const walk = (node: Group, path: string[]) => {
    if ("$value" in node) return;
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith("$") || !isGroup(child)) continue;
      found.push({ path: [...path, key].join("."), key });
      walk(child, [...path, key]);
    }
  };
  walk(root, []);
  return found;
}

/** Every token in the file (a group with $value), with its dotted path and its type, inherited from parent groups. */
export function allTokens(root: Group): Token[] {
  const found: Token[] = [];
  const walk = (node: Group, path: string[], inherited: string | undefined) => {
    const type = typeof node.$type === "string" ? node.$type : inherited;
    if ("$value" in node) {
      found.push({ path: path.join("."), type, value: node.$value as Json });
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (!key.startsWith("$") && isGroup(child)) walk(child, [...path, key], type);
    }
  };
  walk(root, [], undefined);
  return found;
}

/** Problems with one color value (sRGB, a #rrggbb hex, components that match it, alpha in range), or none. */
export function colorProblems(value: Json | undefined): string[] {
  if (!isGroup(value)) return ["not an object"];
  const problems: string[] = [];
  if (value.colorSpace !== "srgb") problems.push(`colorSpace ${JSON.stringify(value.colorSpace)}`);
  const hex = value.hex;
  // Lower case only: the token file writes hex that way, which is stricter than contrast.ts accepts.
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/.test(hex)) return [...problems, `hex ${JSON.stringify(hex)}`];
  const fromHex = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const components = value.components;
  if (!Array.isArray(components) || components.length !== 3) return [...problems, "components isn't 3 numbers"];
  components.forEach((c, i) => {
    if (typeof c !== "number" || Math.abs(c - (fromHex[i] ?? Number.NaN)) > 0.00005) {
      problems.push(`component ${i} ${JSON.stringify(c)} doesn't match ${hex}`);
    }
  });
  const alpha = value.alpha;
  if (alpha !== undefined && (typeof alpha !== "number" || alpha < 0 || alpha > 1)) {
    problems.push(`alpha ${JSON.stringify(alpha)}`);
  }
  return problems;
}

export function dimensionProblems(value: Json | undefined, units: string[]): string[] {
  if (!isGroup(value)) return ["not an object"];
  const problems: string[] = [];
  if (typeof value.value !== "number") problems.push(`value ${JSON.stringify(value.value)}`);
  if (typeof value.unit !== "string" || !units.includes(value.unit))
    problems.push(`unit ${JSON.stringify(value.unit)}`);
  return problems;
}

/** Problems with a token's value for its type, or none. Aliases are checked separately. */
export function valueProblems(token: Token): string[] {
  const { type, value } = token;
  if (aliasTarget(value) !== undefined) return [];
  switch (type) {
    case "color":
      return colorProblems(value);
    case "dimension":
      return dimensionProblems(value, ["px", "rem"]);
    case "duration":
      return dimensionProblems(value, ["ms", "s"]);
    case "cubicBezier": {
      const ok =
        Array.isArray(value) &&
        value.length === 4 &&
        value.every((n) => typeof n === "number") &&
        [value[0], value[2]].every((x) => typeof x === "number" && x >= 0 && x <= 1);
      return ok ? [] : ["not four numbers with x1 and x2 in [0, 1]"];
    }
    case "fontWeight":
      return typeof value === "number" && value >= 1 && value <= 1000 ? [] : ["not a number from 1 to 1000"];
    case "fontFamily": {
      // A brace anywhere means a broken alias, such as "font.family.sans}", that the alias check wouldn't see.
      const family = (f: Json) => typeof f === "string" && f.trim() !== "" && !/[{}]/.test(f);
      return family(value) || (Array.isArray(value) && value.length > 0 && value.every(family))
        ? []
        : ["not a family name or a non-empty list of them"];
    }
    case "shadow": {
      if (!isGroup(value)) return ["not an object"];
      const problems = colorProblems(value.color).map((p) => `color: ${p}`);
      for (const part of ["offsetX", "offsetY", "blur", "spread"]) {
        problems.push(...dimensionProblems(value[part], ["px", "rem"]).map((p) => `${part}: ${p}`));
      }
      return problems;
    }
    default:
      return [`unexpected type ${JSON.stringify(type)}`];
  }
}
