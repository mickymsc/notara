const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  return localDateKey(parsed) === value ? parsed : null;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysUntil(eventDate: string | Date, now = new Date()): number {
  const target = typeof eventDate === "string" ? new Date(eventDate) : eventDate;
  const start = startOfLocalDay(now).getTime();
  const targetStart = startOfLocalDay(target).getTime();
  return Math.round((targetStart - start) / 86_400_000);
}

export function countdownLabel(eventDate: string | Date, now = new Date()): string {
  const difference = daysUntil(eventDate, now);
  if (difference < 0) return dateFormatter.format(new Date(eventDate));
  if (difference === 0) return "Today";
  if (difference === 1) return "Tomorrow";
  if (difference < 7) return `In ${difference} days`;
  return dateFormatter.format(new Date(eventDate));
}

export function shortDate(date: Date): string {
  return dateFormatter.format(date);
}

export function fullDateTime(value: string, allDay = false): string {
  const date = new Date(value);
  if (allDay) {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }
  return dateTimeFormatter.format(date);
}

export function sameLocalDay(first: string | Date, second: string | Date): boolean {
  const left = typeof first === "string" ? new Date(first) : first;
  const right = typeof second === "string" ? new Date(second) : second;
  return localDateKey(left) === localDateKey(right);
}
