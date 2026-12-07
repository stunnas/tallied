import { describe, expect, test } from "bun:test";
import { colorRole, colors, faceRoleOf, hexColor, MONO_LOGO, px, tokenColor, tokenExtensions } from "./theme.ts";

describe("the token readers", () => {
  test("a color token's hex follows an alias to the color it names", () => {
    expect(tokenColor("dashboard.mark-square")).toBe(colors("signal", "light").accent);
    expect(tokenColor("dashboard.mark-strike")).toBe(colors("signal", "dark").play);
    expect(tokenColor("dashboard.mark-stroke")).toBe("#ffffff");
    expect(() => tokenColor("dashboard.touch")).toThrow("dashboard.touch isn't a #rrggbb color");
    expect(() => tokenColor("dashboard.no-such-token")).toThrow("isn't a #rrggbb color");
  });

  test("a dimension in px, following an alias", () => {
    expect(px("dashboard.touch")).toBe(44);
    expect(px("card.padding")).toBe(px("space.6"));
    expect(() => px("dashboard.mark-square")).toThrow("dashboard.mark-square isn't a px dimension");
  });

  test("a family token's face role", () => {
    expect(faceRoleOf("dashboard.total.font-family")).toBe("display");
    expect(faceRoleOf("type.label-mono.font-family")).toBe("mono");
    expect(faceRoleOf("type.body.font-family")).toBe("text");
    expect(() => faceRoleOf("dashboard.touch")).toThrow("isn't the display, sans or mono family");
  });

  test("a group's $extensions, read whole: its keys hold dots", () => {
    expect(tokenExtensions("card")["tallied.border"]).toBe("border.subtle");
    expect(() => tokenExtensions("space")).toThrow("space has no $extensions");
    expect(MONO_LOGO).toEqual({ light: "#000000", dark: "#ffffff" });
  });

  test("checked values name where they came from when they're wrong", () => {
    expect(hexColor("x", "#a1b2c3")).toBe("#a1b2c3");
    expect(() => hexColor("dashboard.mark", "blue")).toThrow("dashboard.mark isn't a #rrggbb color");
    expect(() => hexColor("dashboard.mark", undefined)).toThrow("isn't a #rrggbb color");
    expect(colorRole("x", "chart.3")).toBe("chart.3");
    expect(() => colorRole("tallied.status.fresh", "chart.9")).toThrow("tallied.status.fresh isn't a color role");
  });
});
