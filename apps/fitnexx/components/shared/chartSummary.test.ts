import { describe, expect, it } from "vite-plus/test";
import { changePhrase, spoken } from "./chartSummary";

describe("changePhrase", () => {
  it("describes the last step of a series", () => {
    expect(changePhrase([100, 105])).toBe("up 5 percent");
    expect(changePhrase([1, 200, 150])).toBe("down 25 percent");
    expect(changePhrase([0, 3])).toBe("up from zero");
    expect(changePhrase([4, 4])).toBe("no change");
    expect(changePhrase([7])).toBe("no change");
  });
});

describe("spoken", () => {
  it("rounds to one decimal", () => {
    expect(spoken(4.66)).toBe("4.7");
  });
});
