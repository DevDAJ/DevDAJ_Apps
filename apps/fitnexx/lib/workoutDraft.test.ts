import { describe, expect, it } from "vite-plus/test";
import type { ExerciseEntry } from "./types";
import { fromDateTimeText, toDateTimeText, unfinishedSets, withoutEmptySets } from "./workoutDraft";

const bench: ExerciseEntry = {
  exerciseName: "Bench",
  sets: [
    { weight: 60, reps: 8, setType: "normal" },
    { weight: 0, reps: 0, setType: "normal" },
  ],
};
const run: ExerciseEntry = {
  exerciseName: "Run",
  kind: "cardio",
  sets: [{ weight: 0, reps: 0, setType: "normal", durationSec: 0 }],
};

describe("unfinishedSets", () => {
  it("counts empty sets and ignores ticks the user never uses", () => {
    expect(unfinishedSets([bench, run], [])).toEqual({ empty: 2, unticked: 0 });
  });

  it("counts unticked sets once any set is ticked", () => {
    expect(unfinishedSets([bench, run], [[true]])).toEqual({ empty: 2, unticked: 2 });
  });
});

describe("date and time text", () => {
  it("round-trips a local date and time", () => {
    const iso = fromDateTimeText("2026-12-18", "7:05");
    expect(iso).not.toBeNull();
    expect(toDateTimeText(iso!)).toEqual({ date: "2026-12-18", time: "07:05" });
  });

  it("rejects malformed and impossible values", () => {
    expect(fromDateTimeText("2026-02-31", "10:00")).toBeNull();
    expect(fromDateTimeText("2026-12-18", "25:00")).toBeNull();
    expect(fromDateTimeText("2026-12-18", "10:60")).toBeNull();
    expect(fromDateTimeText("18/12/2026", "10:00")).toBeNull();
  });
});

describe("withoutEmptySets", () => {
  it("drops empty sets and exercises left empty", () => {
    expect(withoutEmptySets([bench, run])).toEqual([{ ...bench, sets: [bench.sets[0]] }]);
  });
});
