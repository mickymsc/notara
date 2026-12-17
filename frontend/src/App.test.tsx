import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Notice, NewNotice } from "./data/notices";
import { formatLocalIso } from "./data/notices";
import { REMINDERS_STORAGE_KEY } from "./data/store";

const clientMocks = vi.hoisted(() => ({
  listNotices: vi.fn(),
  getNotice: vi.fn(),
  createNotice: vi.fn(),
  patchNotice: vi.fn(),
  deleteNotice: vi.fn(),
  getIcsUrl: vi.fn(),
  health: vi.fn(),
}));

vi.mock("./api/client", () => ({
  ...clientMocks,
  ApiError: class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
      this.name = "ApiError";
    }
  },
}));

import App from "./App";

let backendNotices: Notice[];
let createdNoticeId: number;

function dateOffset(days: number, hour: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return formatLocalIso(date);
}

function fixtureNotice(
  notice: Pick<Notice, "id" | "title" | "category" | "eventDate"> &
    Partial<Omit<Notice, "id" | "title" | "category" | "eventDate">>,
): Notice {
  return {
    summary: "A short test notice.",
    body: "Details for the test notice.",
    allDay: false,
    source: "Test source",
    isSpecialOccasion: false,
    pinned: false,
    ...notice,
  };
}

function makeNoticeFixtures(): Notice[] {
  return [
    fixtureNotice({
      id: "fixture-holiday",
      title: "College closed for regional foundation day",
      category: "Holidays",
      eventDate: dateOffset(0, 0),
      allDay: true,
      isSpecialOccasion: true,
      pinned: true,
      status: "Verified",
    }),
    fixtureNotice({
      id: "fixture-exam",
      title: "Internal assessment timetable published",
      category: "Exams",
      eventDate: dateOffset(0, 10),
    }),
    fixtureNotice({
      id: "fixture-placement",
      title: "Campus placement drive: Aster Systems",
      category: "Placements",
      eventDate: dateOffset(2, 9),
      pinned: true,
    }),
    fixtureNotice({
      id: "fixture-workshop",
      title: "Python for data analysis workshop",
      category: "Workshops",
      eventDate: dateOffset(4, 14),
    }),
  ];
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
  backendNotices = makeNoticeFixtures();
  createdNoticeId = 0;
  vi.clearAllMocks();

  clientMocks.listNotices.mockImplementation(async () => [...backendNotices]);
  clientMocks.getNotice.mockImplementation(async (id: string) => {
    const notice = backendNotices.find((item) => item.id === id);
    if (!notice) throw new Error("Notice not found");
    return notice;
  });
  clientMocks.createNotice.mockImplementation(async (input: NewNotice) => {
    const created = { ...input, id: `api-created-${++createdNoticeId}` };
    backendNotices = [...backendNotices, created];
    return created;
  });
  clientMocks.patchNotice.mockImplementation(
    async (
      id: string,
      patch: { pinned?: boolean; status?: Notice["status"] | null },
    ) => {
      const current = backendNotices.find((item) => item.id === id);
      if (!current) throw new Error("Notice not found");
      const updated: Notice = {
        ...current,
        ...(patch.pinned === undefined ? {} : { pinned: patch.pinned }),
        ...("status" in patch ? { status: patch.status ?? undefined } : {}),
      };
      backendNotices = backendNotices.map((item) => (item.id === id ? updated : item));
      return updated;
    },
  );
  clientMocks.deleteNotice.mockImplementation(async (id: string) => {
    backendNotices = backendNotices.filter((item) => item.id !== id);
  });
  clientMocks.getIcsUrl.mockReturnValue("http://localhost:8000/api/notices/test/ics");
  clientMocks.health.mockResolvedValue({ status: "ok" });
});

describe("Feed and notice drawer", () => {
  it("loads API notices, filters by category and search, and opens a detail drawer", async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole("button", { name: "Open Internal assessment timetable published" });
    expect(clientMocks.listNotices).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem("notara.notices.v1")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Exams/ }));
    expect(screen.getAllByText("Internal assessment timetable published").length).toBeGreaterThan(0);
    expect(screen.queryByText("Python for data analysis workshop")).not.toBeInTheDocument();

    const search = screen.getByRole("textbox", { name: "Search notices" });
    await user.clear(search);
    await user.type(search, "unmatchable search");
    expect(screen.getByText("No notices match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await user.click(screen.getByRole("button", { name: "Open Internal assessment timetable published" }));
    expect(screen.getByRole("dialog", { name: "Internal assessment timetable published" })).toBeInTheDocument();
  });

  it("shows a retry action when the API is unavailable", async () => {
    const user = userEvent.setup();
    clientMocks.listNotices.mockRejectedValueOnce(new TypeError("fetch failed"));
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not connect to the Notara API");
    expect(screen.getByText("Offline")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("button", { name: "Open Internal assessment timetable published" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("rolls back an optimistic update when the API write fails", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "CR Desk" }));
    const placementRow = (await screen.findByText("Campus placement drive: Aster Systems")).closest("tr");
    expect(placementRow).not.toBeNull();
    clientMocks.patchNotice.mockRejectedValueOnce(new TypeError("fetch failed"));

    await user.click(within(placementRow!).getByRole("button", { name: "Unpin" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not connect to the Notara API");
    expect(within(placementRow!).getByRole("button", { name: "Unpin" })).toBeInTheDocument();
    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Add Notice" })).toBeDisabled();
  });

  it("closes the drawer with Escape and returns focus to the opened notice", async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = await screen.findByRole("button", {
      name: "Open Internal assessment timetable published",
    });
    row.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(row).toHaveFocus();
  });

  it("copies share text and persists reminder toggles", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Open Internal assessment timetable published" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy share text" }));
    expect(await screen.findByText("Share text copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Internal assessment timetable published"));

    await user.click(screen.getByRole("button", { name: /Remind me on event day/ }));
    expect(screen.getByRole("button", { name: /Remind me on event day/ })).toHaveAttribute("aria-pressed", "true");
    const savedReminders = JSON.parse(window.localStorage.getItem(REMINDERS_STORAGE_KEY) ?? "[]") as string[];
    expect(savedReminders).toContain("fixture-exam");
  });
});

describe("Calendar and add dialog", () => {
  it("selects today and lists its notices in the agenda", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Calendar" }));

    const todayLabel = new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(new Date());
    await user.click(await screen.findByRole("gridcell", { name: `${todayLabel}, 2 notices` }));

    expect(screen.getByRole("button", { name: /Internal assessment timetable published/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /College closed for regional foundation day/ })).toBeInTheDocument();
    expect(window.location.search).toContain("date=");
  });

  it("closes the add dialog with Escape and returns focus to its trigger", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "CR Desk" }));
    const trigger = await screen.findByRole("button", { name: "+ Add Notice" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "Add notice" })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe("CR Desk", () => {
  it("reflects API changes after remounting", async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByRole("button", { name: "CR Desk" }));
    const placementRow = (await screen.findByText("Campus placement drive: Aster Systems")).closest("tr");
    expect(placementRow).not.toBeNull();
    await user.click(within(placementRow!).getByRole("button", { name: "Unpin" }));
    view.unmount();

    render(<App />);
    await user.click(screen.getByRole("button", { name: "CR Desk" }));
    const restoredRow = (await screen.findByText("Campus placement drive: Aster Systems")).closest("tr");
    expect(restoredRow).not.toBeNull();
    expect(within(restoredRow!).getByRole("button", { name: "Pin" })).toBeInTheDocument();
  });

  it("adds, pins, verifies, deletes, and restores notices through the API", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "CR Desk" }));
    await user.click(await screen.findByRole("button", { name: "+ Add Notice" }));

    const dialog = screen.getByRole("dialog", { name: "Add notice" });
    await user.type(within(dialog).getByLabelText("Title"), "Robotics club orientation");
    await user.selectOptions(within(dialog).getByLabelText("Category"), "Extracurricular");
    await user.type(within(dialog).getByLabelText("Summary"), "Meet the student robotics team.");
    await user.type(within(dialog).getByLabelText("Source"), "Student Affairs");
    await user.click(within(dialog).getByRole("button", { name: "Add notice" }));

    const addedRow = (await screen.findByText("Robotics club orientation")).closest("tr");
    expect(addedRow).not.toBeNull();
    expect(clientMocks.createNotice).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Robotics club orientation", category: "Extracurricular" }),
    );
    await user.click(within(addedRow!).getByRole("button", { name: "Pin" }));
    expect(within(addedRow!).getByText("Pinned")).toBeInTheDocument();
    await user.click(within(addedRow!).getByRole("button", { name: "Mark verified" }));
    expect(within(addedRow!).getByText("Verified")).toBeInTheDocument();
    await user.click(within(addedRow!).getByRole("button", { name: "Delete" }));
    expect(screen.queryByText("Robotics club orientation")).not.toBeInTheDocument();
    expect(clientMocks.deleteNotice).toHaveBeenCalledWith("api-created-1");

    await user.click(await screen.findByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Robotics club orientation")).toBeInTheDocument();
    expect(clientMocks.createNotice).toHaveBeenCalledTimes(2);
  });

  it("disables write actions when offline", async () => {
    Object.defineProperty(window.navigator, "onLine", { configurable: true, value: false });
    render(<App />);
    await userEvent.setup().click(screen.getByRole("button", { name: "CR Desk" }));

    expect(await screen.findByRole("button", { name: "+ Add Notice" })).toBeDisabled();
    expect(screen.getByText("Write actions are unavailable while offline.")).toBeInTheDocument();
  });
});
