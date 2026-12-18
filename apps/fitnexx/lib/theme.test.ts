import { describe, expect, it } from "vite-plus/test";
import { applyColorScheme, colors, colorScheme } from "./theme";

describe("applyColorScheme", () => {
  it("swaps the shared palette in place and back", () => {
    const ref = colors;
    const dark = { ...colors };
    applyColorScheme("light");
    expect(colorScheme()).toBe("light");
    expect(colors).toBe(ref);
    expect(colors.background).not.toBe(dark.background);
    expect(Object.keys(colors).sort()).toEqual(Object.keys(dark).sort());
    applyColorScheme("dark");
    expect(colors).toEqual(dark);
  });
});
