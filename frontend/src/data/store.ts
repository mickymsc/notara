import {
  createNotice,
  deleteNotice,
  getNotice,
  listNotices,
  patchNotice,
  type NoticePatch,
} from "../api/client";
import type { Notice, NewNotice } from "./notices";

export const REMINDERS_STORAGE_KEY = "notara.reminders.v1";

export interface NoticeRepository {
  list(): Promise<Notice[]>;
  get(id: string): Promise<Notice>;
  create(notice: NewNotice): Promise<Notice>;
  patch(id: string, patch: NoticePatch): Promise<Notice>;
  delete(id: string): Promise<void>;
}

export const apiNoticeRepository: NoticeRepository = {
  list: () => listNotices(),
  get: getNotice,
  create: createNotice,
  patch: patchNotice,
  delete: deleteNotice,
};

export function loadReminders(): Set<string> {
  try {
    const saved = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!saved) return new Set();
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string")
      ? new Set(parsed)
      : new Set();
  } catch {
    return new Set();
  }
}

export function saveReminders(reminders: Set<string>): void {
  window.localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify([...reminders]));
}
