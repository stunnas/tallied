import { describe, expect, test } from "bun:test";
import { CARD_PRESETS } from "@tallied/core";
import { colors, faceFamilies } from "@tallied/render-cards";
import { contrastRatio } from "../../../tokens/contrast.ts";
import { matchingPresets, nameOf, PRESET_ORDER, presetRow, stepPreset } from "./studio-presets.ts";

describe("the studio's presets", () => {
  test("every preset once, the default first, then by name", () => {
    expect([...PRESET_ORDER].sort()).toEqual([...CARD_PRESETS].sort());
    expect(PRESET_ORDER.map(nameOf)).toEqual([
      "Signal",
      "Bubblegum",
      "Deep sea",
      "Ember",
      "Forest",
      "High contrast",
      "Instrument",
      "Ledger",
      "Matrix",
      "Monochrome",
      "Sunrise",
      "Synthwave",
    ]);
  });

  test("a row takes its colors and faces from the token file, in the scheme asked", () => {
    const row = presetRow("synthwave", "light");
    const c = colors("synthwave", "light");
    expect(row.swatch).toEqual([c["surface.card"], c.accent, c.play, c["chart.3"]]);
    expect(row.faces).toBe(`${faceFamilies("synthwave").display} · ${faceFamilies("synthwave").text}`);
    // A preset whose display and text faces are one family names it once.
    const one = PRESET_ORDER.find((preset) => faceFamilies(preset).display === faceFamilies(preset).text);
    expect(one).toBeDefined();
    if (one !== undefined) expect(presetRow(one, "dark").faces).toBe(faceFamilies(one).display);
    expect(row.isDefault).toBe(false);
    expect(presetRow("signal", "dark").isDefault).toBe(true);
  });

  test("steps go round the list both ways", () => {
    expect(stepPreset("signal", -1)).toBe("synthwave");
    expect(stepPreset("synthwave", 1)).toBe("signal");
    expect(stepPreset("signal", 2)).toBe("deep-sea");
  });

  test("a search matches a name or a face, whatever its case", () => {
    expect(matchingPresets("DEEP", "dark").map((r) => r.preset)).toEqual(["deep-sea"]);
    const face = faceFamilies("bubblegum").display;
    expect(matchingPresets(face.toLowerCase(), "dark").map((r) => r.preset)).toContain("bubblegum");
    expect(matchingPresets("  ", "dark")).toHaveLength(PRESET_ORDER.length);
    expect(matchingPresets("no such preset", "dark")).toEqual([]);
  });
});

test("every preset's accent, which names the chosen preset in the list, keeps 4.5:1 on the dashboard's page", () => {
  for (const scheme of ["dark", "light"] as const) {
    const page = colors("signal", scheme)["surface.page"];
    for (const preset of PRESET_ORDER) {
      const ratio = contrastRatio(presetRow(preset, scheme).accent, page);
      expect([scheme, preset, ratio >= 4.5]).toEqual([scheme, preset, true]);
    }
  }
});
