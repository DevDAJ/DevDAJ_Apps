import { describe, expect, it } from "vite-plus/test";
import { formatMacros, plural } from "./format";

describe("plural", () => {
  it("uses the singular only for exactly one", () => {
    expect(plural(1, "exercise")).toBe("1 exercise");
    expect(plural(0, "exercise")).toBe("0 exercises");
    expect(plural(3, "set")).toBe("3 sets");
  });

  it("accepts an irregular plural", () => {
    expect(plural(2, "entry", "entries")).toBe("2 entries");
  });
});

describe("formatMacros", () => {
  it("spells out each macro with units", () => {
    expect(formatMacros({ protein: 67, carbs: 0, fat: 3 })).toBe(
      "Protein 67 g · Carbs 0 g · Fat 3 g",
    );
  });
});
