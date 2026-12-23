import { describe, expect, it } from "vitest";
import { addMonths, type CalendarEvent, daysIn, formatWhen, isDay, layoutDay, occursOn, spansDays, step } from "@/lib/calendar";

const event = (starts_at: string, ends_at: string, all_day = false): CalendarEvent =>
  ({ id: starts_at, title: "", description: "", location: "", category: "other", starts_at, ends_at, all_day });

describe("calendar dates", () => {
  it("shows whole weeks for any month", () => {
    const days = daysIn("month", "2027-01-15");
    expect([days[0], days.at(-1), days.length]).toEqual(["2026-12-27", "2027-02-06", 42]);
    expect(daysIn("month", "2026-02-10")).toHaveLength(28);
    expect(daysIn("week", "2027-01-01")[0]).toBe("2026-12-27");
  });
  it("steps across month ends and leap years", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2027-01-31", -2)).toBe("2026-11-30");
    expect(step("week", "2026-12-28", 1)).toBe("2027-01-04");
  });
  it("rejects invalid days", () => expect(["2027-02-30", "2027-1-1", "x", undefined, "2027-01-05"].map(isDay)).toEqual([false, false, false, false, true]));
});

describe("events", () => {
  it("belong to every day they touch, but not one they end at midnight", () => {
    const party = event("2027-01-05T18:00", "2027-01-06T00:00");
    expect([occursOn(party, "2027-01-05"), occursOn(party, "2027-01-06"), spansDays(party)]).toEqual([true, false, false]);
    const works = event("2027-01-05T00:00", "2027-01-07T23:59", true);
    expect(["2027-01-04", "2027-01-05", "2027-01-07", "2027-01-08"].map((day) => occursOn(works, day))).toEqual([false, true, true, false]);
  });
  it("sit side by side only when they overlap", () => {
    const layout = layoutDay([event("2027-01-05T10:00", "2027-01-05T11:00"), event("2027-01-05T09:00", "2027-01-05T10:30"), event("2027-01-05T12:00", "2027-01-05T13:00")]);
    expect(layout.map(({ lane, lanes }) => [lane, lanes])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });
  it("read naturally", () => {
    expect(formatWhen(event("2027-01-05T18:30", "2027-01-05T20:00"))).toBe("Tuesday, January 5, 2027, 6:30 PM to 8:00 PM");
    expect(formatWhen(event("2027-01-05T00:00", "2027-01-05T23:59", true))).toBe("Tuesday, January 5, 2027, all day");
  });
});
