import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, type NoticePatch } from "../api/client";
import type { Notice, NewNotice } from "../data/notices";
import { apiNoticeRepository, loadReminders, saveReminders } from "../data/store";

let optimisticNoticeSequence = 0;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `Notara API error (${error.status}): ${error.message}`;
  if (error instanceof Error && error.message) {
    return `Could not connect to the Notara API: ${error.message}`;
  }
  return "Could not connect to the Notara API.";
}

function noticePayload(notice: Notice): NewNotice {
  return {
    title: notice.title,
    summary: notice.summary,
    body: notice.body,
    category: notice.category,
    eventDate: notice.eventDate,
    endDate: notice.endDate,
    allDay: notice.allDay,
    location: notice.location,
    mode: notice.mode,
    source: notice.source,
    sourceUrl: notice.sourceUrl,
    status: notice.status,
    isSpecialOccasion: notice.isSpecialOccasion,
    pinned: notice.pinned,
  };
}

export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [reminders, setReminders] = useState<Set<string>>(loadReminders);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const loadSequence = useRef(0);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  const retry = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError(null);
    try {
      const loaded = await apiNoticeRepository.list();
      if (sequence !== loadSequence.current) return;
      setNotices(loaded);
      setHasLoaded(true);
      setApiUnavailable(false);
    } catch (loadError) {
      if (sequence === loadSequence.current) {
        setError(errorMessage(loadError));
        setApiUnavailable(true);
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void retry();
  }, [retry]);

  const clearApiError = useCallback(() => {
    setError(null);
    setApiUnavailable(false);
  }, []);

  const setApiError = useCallback((cause: unknown) => {
    setError(errorMessage(cause));
    setApiUnavailable(true);
  }, []);

  const addNotice = useCallback(
    async (notice: NewNotice): Promise<Notice> => {
      const optimisticId = `pending-${Date.now()}-${++optimisticNoticeSequence}`;
      const optimisticNotice: Notice = { ...notice, id: optimisticId };
      setNotices((current) => [optimisticNotice, ...current]);

      try {
        const created = await apiNoticeRepository.create(notice);
        setNotices((current) =>
          current.map((item) => (item.id === optimisticId ? created : item)),
        );
        clearApiError();
        return created;
      } catch (cause) {
        setNotices((current) => current.filter((item) => item.id !== optimisticId));
        setApiError(cause);
        throw cause;
      }
    },
    [clearApiError, setApiError],
  );

  const updateNotice = useCallback(
    async (id: string, update: Partial<Pick<Notice, "pinned" | "status">>): Promise<void> => {
      const previous = notices.find((notice) => notice.id === id);
      if (!previous) return;

      setNotices((current) =>
        current.map((notice) => (notice.id === id ? { ...notice, ...update } : notice)),
      );
      const patch: NoticePatch = {};
      if (update.pinned !== undefined) patch.pinned = update.pinned;
      if ("status" in update) patch.status = update.status ?? null;

      try {
        const updated = await apiNoticeRepository.patch(id, patch);
        setNotices((current) =>
          current.map((notice) => (notice.id === id ? updated : notice)),
        );
        clearApiError();
      } catch (cause) {
        setNotices((current) =>
          current.map((notice) => (notice.id === id ? previous : notice)),
        );
        setApiError(cause);
        throw cause;
      }
    },
    [clearApiError, notices, setApiError],
  );

  const deleteNotice = useCallback(
    async (id: string): Promise<void> => {
      const deleted = notices.find((notice) => notice.id === id);
      if (!deleted) return;
      const reminderWasSet = reminders.has(id);
      setNotices((current) => current.filter((notice) => notice.id !== id));
      setReminders((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });

      try {
        await apiNoticeRepository.delete(id);
        clearApiError();
      } catch (cause) {
        setNotices((current) => [deleted, ...current]);
        if (reminderWasSet) {
          setReminders((current) => new Set(current).add(id));
        }
        setApiError(cause);
        throw cause;
      }
    },
    [clearApiError, notices, reminders, setApiError],
  );

  const restoreNotice = useCallback(
    (notice: Notice) => addNotice(noticePayload(notice)),
    [addNotice],
  );

  const toggleReminder = useCallback((id: string) => {
    setReminders((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return {
    notices,
    reminders,
    loading,
    hasLoaded,
    error,
    apiUnavailable,
    retry,
    addNotice,
    updateNotice,
    deleteNotice,
    toggleReminder,
    restoreNotice,
  };
}
