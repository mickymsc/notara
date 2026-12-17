import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, createNotice, getIcsUrl, listNotices, patchNotice } from "./client";
import type { NewNotice } from "../data/notices";

const fetchMock = vi.fn<typeof fetch>();

function response(body: unknown, status = 200): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Unprocessable Entity",
    json: async () => body,
    text: async () => text,
  } as Response;
}

const apiNotice = {
  id: "notice-1",
  title: "Exam timetable",
  summary: "Timetable published.",
  body: "Read the timetable.",
  category: "Exams",
  event_date: "2026-12-20T09:00:00+05:30",
  end_date: null,
  all_day: false,
  location: "Exam Hall",
  mode: null,
  source: "Examination Cell",
  source_url: null,
  status: "Verified",
  is_special_occasion: false,
  pinned: true,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API client", () => {
  it("maps API notices to the frontend shape and encodes list filters", async () => {
    fetchMock.mockResolvedValue(response([apiNotice]));

    await expect(listNotices({ category: "Exams", q: "mid term" })).resolves.toEqual([
      {
        id: "notice-1",
        title: "Exam timetable",
        summary: "Timetable published.",
        body: "Read the timetable.",
        category: "Exams",
        eventDate: "2026-12-20T09:00:00+05:30",
        endDate: undefined,
        allDay: false,
        location: "Exam Hall",
        mode: undefined,
        source: "Examination Cell",
        sourceUrl: undefined,
        status: "Verified",
        isSpecialOccasion: false,
        pinned: true,
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/notices?category=Exams&q=mid+term",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("posts notice fields in the backend schema and exposes the ICS URL", async () => {
    fetchMock.mockResolvedValue(response(apiNotice, 201));
    const notice: NewNotice = {
      title: "Exam timetable",
      summary: "Timetable published.",
      body: "Read the timetable.",
      category: "Exams",
      eventDate: "2026-12-20T09:00:00+05:30",
      allDay: false,
      location: "Exam Hall",
      source: "Examination Cell",
      status: "Verified",
      isSpecialOccasion: false,
      pinned: true,
    };

    const created = await createNotice(notice);

    expect(created.id).toBe("notice-1");
    const [, options] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(options?.body))).toEqual({
      title: "Exam timetable",
      summary: "Timetable published.",
      body: "Read the timetable.",
      category: "Exams",
      event_date: "2026-12-20T09:00:00+05:30",
      end_date: null,
      all_day: false,
      location: "Exam Hall",
      mode: null,
      source: "Examination Cell",
      source_url: null,
      status: "Verified",
      is_special_occasion: false,
      pinned: true,
    });
    expect(getIcsUrl("notice/one")).toBe("http://localhost:8000/api/notices/notice%2Fone/ics");
  });

  it("sends null status when un-verifying a notice", async () => {
    fetchMock.mockResolvedValue(response({ ...apiNotice, status: null }));

    await patchNotice("notice-1", { pinned: false, status: null });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/notices/notice-1");
    expect(options?.method).toBe("PATCH");
    expect(JSON.parse(String(options?.body))).toEqual({ pinned: false, status: null });
  });

  it("throws ApiError with the backend detail for non-OK responses", async () => {
    fetchMock.mockResolvedValue(response({ detail: "Invalid event date" }, 422));
    const request = listNotices();

    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({
      status: 422,
      message: "Invalid event date",
    });
  });
});
