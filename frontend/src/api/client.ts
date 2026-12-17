import type { Notice, NoticeCategory, NoticeStatus, NewNotice } from "../data/notices";

const API_BASE = (import.meta.env.VITE_API_BASE ?? "http://localhost:8000").replace(/\/+$/, "");

interface ApiNotice {
  id: string;
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  event_date: string;
  end_date: string | null;
  all_day: boolean;
  location: string | null;
  mode: string | null;
  source: string;
  source_url: string | null;
  status: NoticeStatus | null;
  is_special_occasion: boolean;
  pinned: boolean;
}

interface ApiNoticePayload {
  title: string;
  summary: string;
  body: string;
  category: NoticeCategory;
  event_date: string;
  end_date: string | null;
  all_day: boolean;
  location: string | null;
  mode: string | null;
  source: string;
  source_url: string | null;
  status: NoticeStatus | null;
  is_special_occasion: boolean;
  pinned: boolean;
}

export interface NoticeFilters {
  category?: NoticeCategory;
  q?: string;
}

export interface NoticePatch {
  pinned?: boolean;
  status?: NoticeStatus | null;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function errorFromResponse(response: Response): Promise<ApiError> {
  const body = await response.text();
  let message = body;

  if (body) {
    try {
      const parsed: unknown = JSON.parse(body);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "detail" in parsed &&
        typeof parsed.detail === "string"
      ) {
        message = parsed.detail;
      }
    } catch {
      message = body;
    }
  }

  return new ApiError(
    response.status,
    message || response.statusText || `Request failed with status ${response.status}`,
  );
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) throw await errorFromResponse(response);
  return (await response.json()) as T;
}

async function requestNoContent(path: string, init: RequestInit = {}): Promise<void> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) throw await errorFromResponse(response);
}

function fromApiNotice(notice: ApiNotice): Notice {
  return {
    id: notice.id,
    title: notice.title,
    summary: notice.summary,
    body: notice.body,
    category: notice.category,
    eventDate: notice.event_date,
    endDate: notice.end_date ?? undefined,
    allDay: notice.all_day,
    location: notice.location ?? undefined,
    mode: notice.mode ?? undefined,
    source: notice.source,
    sourceUrl: notice.source_url ?? undefined,
    status: notice.status ?? undefined,
    isSpecialOccasion: notice.is_special_occasion,
    pinned: notice.pinned,
  };
}

function toApiPayload(notice: NewNotice): ApiNoticePayload {
  return {
    title: notice.title,
    summary: notice.summary,
    body: notice.body,
    category: notice.category,
    event_date: notice.eventDate,
    end_date: notice.endDate ?? null,
    all_day: notice.allDay,
    location: notice.location ?? null,
    mode: notice.mode ?? null,
    source: notice.source,
    source_url: notice.sourceUrl ?? null,
    status: notice.status ?? null,
    is_special_occasion: notice.isSpecialOccasion,
    pinned: notice.pinned,
  };
}

export async function listNotices(filters: NoticeFilters = {}): Promise<Notice[]> {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  const query = params.size ? `?${params.toString()}` : "";
  const response = await requestJson<ApiNotice[]>(`/api/notices${query}`);
  return response.map(fromApiNotice);
}

export async function getNotice(id: string): Promise<Notice> {
  const response = await requestJson<ApiNotice>(`/api/notices/${encodeURIComponent(id)}`);
  return fromApiNotice(response);
}

export async function createNotice(notice: NewNotice): Promise<Notice> {
  const response = await requestJson<ApiNotice>("/api/notices", {
    method: "POST",
    body: JSON.stringify(toApiPayload(notice)),
  });
  return fromApiNotice(response);
}

export async function patchNotice(id: string, patch: NoticePatch): Promise<Notice> {
  const payload: NoticePatch = {};
  if (patch.pinned !== undefined) payload.pinned = patch.pinned;
  if ("status" in patch) payload.status = patch.status ?? null;

  const response = await requestJson<ApiNotice>(`/api/notices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return fromApiNotice(response);
}

export function getIcsUrl(id: string): string {
  return `${API_BASE}/api/notices/${encodeURIComponent(id)}/ics`;
}

export async function health(): Promise<{ status: string }> {
  return requestJson<{ status: string }>("/api/health");
}

export async function deleteNotice(id: string): Promise<void> {
  await requestNoContent(`/api/notices/${encodeURIComponent(id)}`, { method: "DELETE" });
}
