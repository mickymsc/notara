export const NOTICE_CATEGORIES = [
  "Exams",
  "Placements",
  "Workshops",
  "Events",
  "Extracurricular",
  "Holidays",
  "Other",
] as const;

export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number];
export type NoticeStatus = "Updated" | "Pinned" | "Verified";

export interface Notice {
  id: string;
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  eventDate: string;
  endDate?: string;
  allDay: boolean;
  location?: string;
  mode?: string;
  source: string;
  sourceUrl?: string;
  status?: NoticeStatus;
  isSpecialOccasion: boolean;
  pinned: boolean;
}

export type NewNotice = Omit<Notice, "id">;

export function formatLocalIso(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
  return `${local}${sign}${hours}:${minutes}`;
}
