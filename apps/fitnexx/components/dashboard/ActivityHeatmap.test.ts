import { describe, expect, it, vi } from "vite-plus/test";
import { weeklyConsistency } from "./ActivityHeatmap";

vi.mock("react-native", () => ({}));
vi.mock("../shared/ui", () => ({}));
vi.mock("../shared/InfoHint", () => ({}));

describe("weeklyConsistency", () => {
  it("is the share of weeks with any session, capped by design at 100", () => {
    const week = (...counts: number[]) => counts.map((count) => ({ count }));
    expect(weeklyConsistency([week(1, 0, 2, 1, 1), week(0, 0), week(3)])).toBe(67);
    expect(weeklyConsistency([week(1, 1, 1, 1, 1, 1, 1)])).toBe(100);
    expect(weeklyConsistency([])).toBe(0);
  });
});
