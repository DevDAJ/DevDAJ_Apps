import { describe, expect, it, vi } from "vite-plus/test";
import { mainButtonIndex } from "./Dialog";

vi.mock("react-native", () => ({}));
vi.mock("./ui", () => ({}));

describe("mainButtonIndex", () => {
  it("picks the last button that is not Cancel", () => {
    expect(mainButtonIndex([{ text: "Cancel", style: "cancel" }, { text: "Delete" }])).toBe(1);
    expect(mainButtonIndex([{ text: "Delete" }, { text: "Cancel", style: "cancel" }])).toBe(0);
  });

  it("falls back to the last button when every one is Cancel", () => {
    expect(mainButtonIndex([{ text: "OK", style: "cancel" }])).toBe(0);
  });
});
