import { describe, expect, it } from "vitest";
import { chargeDay, meetings, shortDay } from "./format";

describe("settlement formatting", () => {
  it("uses Polish plurals for meetings", () => {
    expect([1, 2, 4, 5, 12, 14, 22, 25, 112].map(meetings)).toEqual([
      "1 spotkanie",
      "2 spotkania",
      "4 spotkania",
      "5 spotkań",
      "12 spotkań",
      "14 spotkań",
      "22 spotkania",
      "25 spotkań",
      "112 spotkań",
    ]);
  });

  it("shows the year only outside the current year in Warsaw time", () => {
    const now = new Date("2026-12-06T10:00:00Z");
    expect(chargeDay("2026-11-10T17:00:00Z", now)).toBe("wtorek, 10 listopada");
    expect(shortDay("2025-12-31T23:30:00Z", now)).toBe("1 stycznia");
    expect(shortDay("2025-12-30T12:00:00Z", now)).toBe("30 grudnia 2025");
  });
});
