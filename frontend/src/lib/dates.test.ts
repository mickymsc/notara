import { afterEach, describe, expect, it, vi } from "vitest";

import { countdownLabel, daysUntil } from "./dates";

describe("countdown dates", () => {
  afterEach(() => vi.useRealTimers());

  it("counts calendar days across local midnight rather than elapsed 24-hour periods", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 8, 23, 58));
    const tomorrow = new Date(2026, 2, 9, 0, 3);

    expect(countdownLabel(tomorrow.toISOString())).toBe("Tomorrow");
    expect(daysUntil(tomorrow)).toBe(1);
  });

  it("uses the current local day for dates around a DST offset change", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-08T01:30:00-05:00"));

    expect(daysUntil(new Date("2026-03-09T00:15:00-04:00"))).toBe(1);
    expect(countdownLabel(new Date("2026-03-09T00:15:00-04:00"))).toBe("Tomorrow");
  });

  it("formats past events as dates instead of negative countdowns", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 10, 12));

    expect(countdownLabel(new Date(2026, 5, 9, 18))).not.toContain("In -");
  });
});
