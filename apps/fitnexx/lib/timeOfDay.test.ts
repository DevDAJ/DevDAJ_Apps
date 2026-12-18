import { describe, expect, it } from "vite-plus/test";
import { formatTimeOfDay, from24, parseWheelInput, to24 } from "./timeOfDay";

describe("timeOfDay", () => {
  it("converts 12-hour to 24-hour", () => {
    expect(to24(12, "AM")).toBe(0);
    expect(to24(12, "PM")).toBe(12);
    expect(to24(1, "PM")).toBe(13);
  });

  it("converts 24-hour to 12-hour", () => {
    expect(from24(0)).toEqual({ h12: 12, period: "AM" });
    expect(from24(23)).toEqual({ h12: 11, period: "PM" });
  });

  it("formats time for 24-hour and 12-hour clocks", () => {
    expect(formatTimeOfDay(8, 5, true)).toBe("08:05");
    expect(formatTimeOfDay(0, 0, false)).toBe("12:00 AM");
    expect(formatTimeOfDay(13, 30, false)).toBe("1:30 PM");
  });

  it("parses wheel input within range", () => {
    expect(parseWheelInput("7", 1, 12)).toBe(7);
    expect(parseWheelInput("07", 0, 23)).toBe(7);
    expect(parseWheelInput("0", 0, 59)).toBe(0);
  });

  it("rejects invalid wheel input", () => {
    expect(parseWheelInput("", 0, 59)).toBeUndefined();
    expect(parseWheelInput("  ", 0, 59)).toBeUndefined();
    expect(parseWheelInput("13", 1, 12)).toBeUndefined();
    expect(parseWheelInput("60", 0, 59)).toBeUndefined();
    expect(parseWheelInput("-1", 0, 59)).toBeUndefined();
    expect(parseWheelInput("1a", 0, 59)).toBeUndefined();
    expect(parseWheelInput("100", 0, 59)).toBeUndefined();
  });
});
