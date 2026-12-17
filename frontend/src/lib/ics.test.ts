import { describe, expect, it } from "vitest";

import type { Notice } from "../data/notices";
import { createIcs } from "./ics";

const notice: Notice = {
  id: "ics-test",
  title: "Exam, review; final",
  summary: "Bring notes",
  body: "First line\nSecond, line; with slash \\",
  category: "Exams",
  eventDate: "2026-06-21T09:00:00+05:30",
  allDay: false,
  location: "Hall A, South",
  source: "Exam Cell",
  isSpecialOccasion: false,
  pinned: false,
};

describe("ICS export", () => {
  it("includes calendar and event fields with CRLF formatting and escaped text", () => {
    const result = createIcs(notice, new Date("2026-06-01T00:00:00Z"));

    expect(result).toContain("BEGIN:VCALENDAR\r\n");
    expect(result).toContain("VERSION:2.0\r\n");
    expect(result).toContain("BEGIN:VEVENT\r\n");
    expect(result).toContain("UID:ics-test@notara\r\n");
    expect(result).toContain("DTSTAMP:20260601T000000Z\r\n");
    expect(result).toContain("DTSTART:20260621T033000Z\r\n");
    expect(result).toContain("SUMMARY:Exam\\, review\\; final\r\n");
    expect(result).toContain("LOCATION:Hall A\\, South\r\n");
    expect(result).toContain(
      String.raw`First line\nSecond\, line\; with slash \\\nSource: Exam Cell`,
    );
    expect(result).not.toMatch(/(?<!\r)\n/);
  });

  it("writes all-day dates as DATE values and uses an exclusive next-day end", () => {
    const result = createIcs({ ...notice, allDay: true, eventDate: "2026-06-21T00:00:00+05:30" });

    expect(result).toContain("DTSTART;VALUE=DATE:20260621\r\n");
    expect(result).toContain("DTEND;VALUE=DATE:20260622\r\n");
  });
});
