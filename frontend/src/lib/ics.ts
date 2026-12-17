import type { Notice } from "../data/notices";

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function formatDateKey(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${year}${month}${day}`;
}

function nextDateKey(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}${String(next.getUTCMonth() + 1).padStart(2, "0")}${String(
    next.getUTCDate(),
  ).padStart(2, "0")}`;
}

function formatUtcDateTime(value: string): string {
  return formatUtc(new Date(value));
}

function foldLine(line: string): string {
  const segments: string[] = [];
  let segment = "";
  let length = 0;
  for (const character of line) {
    const charLength = new TextEncoder().encode(character).length;
    if (length + charLength > 75) {
      segments.push(segment);
      segment = ` ${character}`;
      length = 1 + charLength;
    } else {
      segment += character;
      length += charLength;
    }
  }
  segments.push(segment);
  return segments.join("\r\n");
}

export function createIcs(notice: Notice, now = new Date()): string {
  const start = new Date(notice.eventDate);
  const end = notice.endDate
    ? new Date(notice.endDate)
    : new Date(start.getTime() + (notice.allDay ? 86_400_000 : 3_600_000));
  const startLine = notice.allDay
    ? `DTSTART;VALUE=DATE:${formatDateKey(notice.eventDate)}`
    : `DTSTART:${formatUtcDateTime(notice.eventDate)}`;
  const endLine = notice.allDay
    ? `DTEND;VALUE=DATE:${notice.endDate ? formatDateKey(notice.endDate) : nextDateKey(notice.eventDate)}`
    : `DTEND:${formatUtc(end)}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Notara//Campus Notices//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${escapeText(notice.id)}@notara`,
    `DTSTAMP:${formatUtc(now)}`,
    startLine,
    endLine,
    `SUMMARY:${escapeText(notice.title)}`,
    ...(notice.location ? [`LOCATION:${escapeText(notice.location)}`] : []),
    `DESCRIPTION:${escapeText(`${notice.body}\nSource: ${notice.source}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function downloadIcs(notice: Notice): void {
  const blob = new Blob([createIcs(notice)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `notara-${notice.id}.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
