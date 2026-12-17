import { useEffect, useMemo, useRef, useState } from "react";

import {
  formatLocalIso,
  NOTICE_CATEGORIES,
  type Notice,
  type NoticeCategory,
  type NewNotice,
} from "./data/notices";
import { countdownLabel, fullDateTime, localDateKey, parseLocalDateKey, sameLocalDay, shortDate } from "./lib/dates";
import { downloadIcs } from "./lib/ics";
import {
  readUrlState,
  writeUrlState,
  type AppTab,
  type UrlState,
} from "./lib/urlState";
import { useNotices } from "./hooks/useNotices";

type ToastMessage = {
  text: string;
  undo?: () => void;
};

function useUrlState() {
  const [urlState, setUrlState] = useState<UrlState>(() => readUrlState());

  useEffect(() => {
    const handlePopState = () => setUrlState(readUrlState());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const updateUrl = (patch: Partial<UrlState>, mode: "push" | "replace" = "push") => {
    setUrlState((current) => writeUrlState(current, patch, mode));
  };

  return { urlState, updateUrl };
}

function useFocusTrap(
  active: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
  onClose: () => void,
  returnFocusRef?: React.RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!active) return;
    const previousFocus = returnFocusRef?.current ?? document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const container = containerRef.current;
    const focusable = () =>
      container?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
    focusable()?.[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items?.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [active, containerRef, returnFocusRef]);
}

function BellIcon({ active }: { active: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="bell-icon">
      <path
        d="M15.5 8a5.5 5.5 0 0 0-11 0c0 6-2 6-2 7.5h15C17.5 14 15.5 14 15.5 8ZM8 18h4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {active ? <circle cx="16.5" cy="3.5" r="2" fill="currentColor" /> : null}
    </svg>
  );
}

function NoticeRow({
  notice,
  reminders,
  onOpen,
  onToggleReminder,
}: {
  notice: Notice;
  reminders: Set<string>;
  onOpen: (notice: Notice, trigger: HTMLElement) => void;
  onToggleReminder: (notice: Notice) => void;
}) {
  const reminderOn = reminders.has(notice.id);
  const dateLabel = countdownLabel(notice.eventDate);
  return (
    <article
      className="notice-row"
      tabIndex={0}
      role="button"
      aria-label={`Open ${notice.title}`}
      onClick={(event) => onOpen(notice, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(notice, event.currentTarget);
        }
      }}
    >
      <div className={`date-tag ${dateLabel === "Today" ? "date-tag-today" : ""}`}>
        <span>{dateLabel}</span>
        <span className="tabular">{shortDate(new Date(notice.eventDate))}</span>
      </div>
      <div className="notice-row-copy">
        <div className="notice-title-line">
          <h3>{notice.title}</h3>
          {notice.pinned ? <span className="status-chip pinned-chip">Pinned</span> : null}
          {!notice.pinned && notice.status ? (
            <span className={`status-chip ${notice.status.toLowerCase()}-chip`}>
              {notice.status}
            </span>
          ) : null}
        </div>
        <p className="notice-summary">{notice.summary}</p>
        <span className="category-label">
          <span className={`category-dot category-${notice.category.toLowerCase()}`} />
          {notice.category}
          {notice.isSpecialOccasion ? <span className="special-label">Special occasion</span> : null}
        </span>
      </div>
      <button
        className={`icon-button reminder-button ${reminderOn ? "reminder-on" : ""}`}
        type="button"
        aria-label={`${reminderOn ? "Turn off" : "Set"} reminder for ${notice.title}`}
        aria-pressed={reminderOn}
        title={`${reminderOn ? "Turn off" : "Set"} reminder`}
        onClick={(event) => {
          event.stopPropagation();
          onToggleReminder(notice);
        }}
      >
        <BellIcon active={reminderOn} />
      </button>
    </article>
  );
}

function Modal({
  offline,
  onClose,
  onSubmit,
}: {
  offline: boolean;
  onClose: () => void;
  onSubmit: (notice: NewNotice) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  useFocusTrap(true, dialogRef, onClose);
  const [allDay, setAllDay] = useState(false);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const eventDate = String(data.get("eventDate"));
    const category = String(data.get("category")) as NoticeCategory;
    const localDate = new Date(`${eventDate}T${allDay ? "00:00:00" : "09:00:00"}`);
    onSubmit({
      title: String(data.get("title")).trim(),
      summary: String(data.get("summary")).trim(),
      body: String(data.get("summary")).trim(),
      category,
      eventDate: formatLocalIso(localDate),
      allDay,
      source: String(data.get("source")).trim(),
      location: String(data.get("location")).trim() || undefined,
      mode: String(data.get("mode")).trim() || undefined,
      isSpecialOccasion: data.get("specialOccasion") === "on",
      pinned: false,
    });
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-notice-title"
        ref={dialogRef}
      >
        <div className="dialog-heading">
          <h2 id="add-notice-title">Add notice</h2>
          <button className="icon-button close-button" type="button" onClick={onClose} aria-label="Close dialog">
            ×
          </button>
        </div>
        <form className="notice-form" onSubmit={submit}>
          <label>
            Title
            <input ref={titleRef} name="title" required maxLength={120} />
          </label>
          <div className="form-grid">
            <label>
              Category
              <select name="category" defaultValue="Events">
                {NOTICE_CATEGORIES.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </label>
            <label>
              Event date
              <input
                name="eventDate"
                type="date"
                required
                defaultValue={localDateKey(new Date())}
              />
            </label>
          </div>
          <label className="checkbox-label">
            <input type="checkbox" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} />
            All day
          </label>
          <label>
            Summary
            <textarea name="summary" required rows={3} maxLength={500} />
          </label>
          <label>
            Source
            <input name="source" required maxLength={100} />
          </label>
          <div className="form-grid">
            <label>
              Location <span className="optional-label">Optional</span>
              <input name="location" maxLength={120} />
            </label>
            <label>
              Mode <span className="optional-label">Optional</span>
              <input name="mode" maxLength={60} placeholder="In person, online…" />
            </label>
          </div>
          <label className="checkbox-label">
            <input name="specialOccasion" type="checkbox" />
            Special occasion
          </label>
          <div className="dialog-actions">
            <button type="button" className="text-button" onClick={onClose}>Cancel</button>
            <button className="primary-button" type="submit" disabled={offline} title={offline ? "Unavailable while offline" : undefined}>Add notice</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function NoticeDrawer({
  notice,
  reminders,
  onClose,
  onToggleReminder,
  onShare,
  returnFocusRef,
  notify,
}: {
  notice: Notice;
  reminders: Set<string>;
  onClose: () => void;
  onToggleReminder: (notice: Notice) => void;
  onShare: (notice: Notice) => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
  notify: (message: string) => void;
}) {
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(true, drawerRef, onClose, returnFocusRef);
  const reminderOn = reminders.has(notice.id);

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" ref={drawerRef}>
        <div className="drawer-heading">
          <div className="category-label">
            <span className={`category-dot category-${notice.category.toLowerCase()}`} />
            {notice.category}
            {notice.isSpecialOccasion ? <span className="special-label">Special occasion</span> : null}
          </div>
          <button className="icon-button close-button" type="button" aria-label="Close details" onClick={onClose}>×</button>
        </div>
        <div className="drawer-content">
          <div className="drawer-status">
            {notice.pinned ? <span className="status-chip pinned-chip">Pinned</span> : null}
            {notice.status && notice.status !== "Pinned" ? (
              <span className={`status-chip ${notice.status.toLowerCase()}-chip`}>{notice.status}</span>
            ) : null}
          </div>
          <h2 id="drawer-title">{notice.title}</h2>
          <p className="drawer-summary">{notice.summary}</p>
          <div className="detail-block">
            <h3>When</h3>
            <p className="tabular">{fullDateTime(notice.eventDate, notice.allDay)}</p>
          </div>
          {notice.location || notice.mode ? (
            <div className="detail-block">
              <h3>Where</h3>
              {notice.location ? <p>{notice.location}</p> : null}
              {notice.mode ? <p>{notice.mode}</p> : null}
            </div>
          ) : null}
          <div className="detail-block">
            <h3>Details</h3>
            <p className="body-copy">{notice.body}</p>
          </div>
          <div className="detail-block">
            <h3>Source</h3>
            <p>{notice.source}</p>
          </div>
          <div className="drawer-actions">
            <button className="outline-button" type="button" onClick={() => notify("Original document preview is not available in this demo.")}>
              Open Original PDF
            </button>
            <button className="outline-button" type="button" onClick={() => downloadIcs(notice)}>
              Add to Calendar
            </button>
            <button
              className={`reminder-toggle ${reminderOn ? "reminder-on" : ""}`}
              type="button"
              aria-pressed={reminderOn}
              onClick={() => onToggleReminder(notice)}
            >
              <BellIcon active={reminderOn} />
              Remind me on event day
              <span className="toggle-state">{reminderOn ? "On" : "Off"}</span>
            </button>
            <button className="text-button share-button" type="button" onClick={() => onShare(notice)}>
              Copy share text
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

function FeedView({
  notices,
  reminders,
  category,
  query,
  onCategory,
  onClearFilters,
  onOpen,
  onToggleReminder,
}: {
  notices: Notice[];
  reminders: Set<string>;
  category: string;
  query: string;
  onCategory: (category: string) => void;
  onClearFilters: () => void;
  onOpen: (notice: Notice, trigger: HTMLElement) => void;
  onToggleReminder: (notice: Notice) => void;
}) {
  const todayNotices = notices.filter((notice) => sameLocalDay(notice.eventDate, new Date()));
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return notices
      .filter((notice) => !category || notice.category === category)
      .filter(
        (notice) =>
          !normalizedQuery ||
          `${notice.title} ${notice.summary}`.toLocaleLowerCase().includes(normalizedQuery),
      )
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
        return new Date(left.eventDate).getTime() - new Date(right.eventDate).getTime();
      });
  }, [notices, category, query]);
  const nextNotice = [...notices]
    .filter((notice) => new Date(notice.eventDate).getTime() > Date.now())
    .sort((left, right) => new Date(left.eventDate).getTime() - new Date(right.eventDate).getTime())[0];

  return (
    <section aria-label="Notice feed">
      <section className="today-section" aria-labelledby="today-heading">
        <div className="section-heading">
          <h2 id="today-heading">Today</h2>
          <span className="muted-text">{todayNotices.length} {todayNotices.length === 1 ? "notice" : "notices"}</span>
        </div>
        {todayNotices.length ? (
          <div className="today-strip">
            {todayNotices.map((notice) => (
              <div className="today-item" key={notice.id}>
                <button className="today-title" type="button" onClick={(event) => onOpen(notice, event.currentTarget)}>
                  <span className="today-indicator" />
                  <span>{notice.title}</span>
                </button>
                <button
                  type="button"
                  className={`icon-button reminder-button ${reminders.has(notice.id) ? "reminder-on" : ""}`}
                  aria-label={`${reminders.has(notice.id) ? "Turn off" : "Set"} reminder for ${notice.title}`}
                  aria-pressed={reminders.has(notice.id)}
                  onClick={() => onToggleReminder(notice)}
                >
                  <BellIcon active={reminders.has(notice.id)} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="nothing-today">
            Nothing scheduled today — {nextNotice ? <>next up: <button type="button" onClick={(event) => onOpen(nextNotice, event.currentTarget)}>{nextNotice.title}</button> on {shortDate(new Date(nextNotice.eventDate))}</> : "no upcoming notices."}
          </p>
        )}
      </section>

      <div className="filter-heading">
        <h2>Notices</h2>
      </div>
      <div className="filter-list" role="group" aria-label="Filter by category">
        <button type="button" className={`filter-pill ${!category ? "filter-active" : ""}`} aria-pressed={!category} onClick={() => onCategory("")}>
          All <span>{notices.length}</span>
        </button>
        {NOTICE_CATEGORIES.map((item) => {
          const count = notices.filter((notice) => notice.category === item).length;
          return (
            <button
              type="button"
              className={`filter-pill ${category === item ? "filter-active" : ""}`}
              aria-pressed={category === item}
              key={item}
              onClick={() => onCategory(category === item ? "" : item)}
            >
              {item} <span>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="notice-list" aria-live="polite">
        {filtered.map((notice) => (
          <NoticeRow
            key={notice.id}
            notice={notice}
            reminders={reminders}
            onOpen={onOpen}
            onToggleReminder={onToggleReminder}
          />
        ))}
        {!filtered.length ? (
          <div className="empty-state">
            <p>No notices match these filters.</p>
            <button type="button" className="text-button" onClick={onClearFilters}>Clear filters</button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function CalendarView({
  notices,
  selectedDate,
  onDate,
  onOpen,
}: {
  notices: Notice[];
  selectedDate: string;
  onDate: (date: string) => void;
  onOpen: (notice: Notice, trigger: HTMLElement) => void;
}) {
  const selected = parseLocalDateKey(selectedDate) ?? new Date();
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  useEffect(() => {
    const next = parseLocalDateKey(selectedDate);
    if (next) setVisibleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  }, [selectedDate]);

  const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay();
  const dayCount = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((firstDay + dayCount) / 7) * 7;
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(visibleMonth);
  const noticesOnSelected = notices.filter((notice) => sameLocalDay(notice.eventDate, selected));

  function moveMonth(amount: number) {
    const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1);
    setVisibleMonth(next);
    onDate(localDateKey(next));
  }

  function noticeDotColor(notice: Notice): string {
    if (notice.category === "Holidays" || notice.isSpecialOccasion) return "calendar-dot-charcoal";
    if (notice.category === "Exams" || notice.category === "Placements") return "calendar-dot-orange";
    if (notice.category === "Workshops" || notice.category === "Events") return "calendar-dot-teal";
    return "calendar-dot-muted";
  }

  return (
    <section className="calendar-layout" aria-label="Notice calendar">
      <div className="calendar-main">
        <div className="calendar-heading">
          <button type="button" className="icon-button month-arrow" aria-label="Previous month" onClick={() => moveMonth(-1)}>‹</button>
          <h2>{monthLabel}</h2>
          <button type="button" className="icon-button month-arrow" aria-label="Next month" onClick={() => moveMonth(1)}>›</button>
        </div>
        <div className="calendar-grid" role="grid" aria-label={monthLabel}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <span className="weekday" role="columnheader" key={day}>{day}</span>
          ))}
          {Array.from({ length: cellCount }, (_, index) => {
            const dayNumber = index - firstDay + 1;
            if (dayNumber < 1 || dayNumber > dayCount) return <span className="calendar-cell calendar-empty" key={`empty-${index}`} />;
            const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), dayNumber);
            const key = localDateKey(date);
            const dayNotices = notices.filter((notice) => sameLocalDay(notice.eventDate, date));
            const isToday = sameLocalDay(date, new Date());
            return (
              <button
                type="button"
                key={key}
                role="gridcell"
                aria-label={`${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(date)}${dayNotices.length ? `, ${dayNotices.length} notices` : ""}`}
                aria-pressed={key === selectedDate}
                className={`calendar-cell ${isToday ? "calendar-today" : ""} ${key === selectedDate ? "calendar-selected" : ""}`}
                onClick={() => onDate(key)}
              >
                <span>{dayNumber}</span>
                {dayNotices.length ? (
                  <span className="calendar-dots">
                    {dayNotices.slice(0, 3).map((notice) => <i key={notice.id} className={noticeDotColor(notice)} />)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="calendar-legend">
          <span><i className="calendar-dot-orange" /> Exams / placements</span>
          <span><i className="calendar-dot-teal" /> Workshops / events</span>
          <span><i className="calendar-dot-charcoal" /> Holidays / special</span>
        </div>
      </div>
      <aside className="agenda">
        <div className="agenda-heading">
          <h2>Agenda</h2>
          <span className="tabular">{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(selected)}</span>
        </div>
        {noticesOnSelected.length ? (
          <div className="agenda-list">
            {noticesOnSelected.map((notice) => (
              <button className="agenda-item" type="button" key={notice.id} onClick={(event) => onOpen(notice, event.currentTarget)}>
                <span className={`agenda-marker ${noticeDotColor(notice)}`} />
                <span>
                  <strong>{notice.title}</strong>
                  <small>{notice.allDay ? "All day" : fullDateTime(notice.eventDate).split(" at ")[1] ?? fullDateTime(notice.eventDate)}</small>
                </span>
              </button>
            ))}
          </div>
        ) : <p className="agenda-empty">Nothing scheduled for this day.</p>}
      </aside>
    </section>
  );
}

function DeskView({
  notices,
  offline,
  onAdd,
  onPin,
  onVerify,
  onDelete,
}: {
  notices: Notice[];
  offline: boolean;
  onAdd: () => void;
  onPin: (notice: Notice) => void;
  onVerify: (notice: Notice) => void;
  onDelete: (notice: Notice) => void;
}) {
  const sorted = [...notices].sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
  return (
    <section aria-label="CR Desk">
      <div className="desk-heading">
        <div>
          <h2>CR Desk</h2>
          <p className="muted-text">Keep campus information clear and up to date.</p>
        </div>
        <button className="primary-button" type="button" onClick={onAdd} disabled={offline} title={offline ? "Unavailable while offline" : undefined}>+ Add Notice</button>
      </div>
      {offline ? <p className="offline-note">Write actions are unavailable while offline.</p> : null}
      <div className="desk-table-wrap">
        <table className="desk-table">
          <thead>
            <tr><th>Title</th><th>Category</th><th>Event date</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {sorted.map((notice) => (
              <tr key={notice.id}>
                <td className="desk-title">{notice.title}</td>
                <td>{notice.category}</td>
                <td className="tabular">{shortDate(new Date(notice.eventDate))}</td>
                <td>
                  <div className="desk-status">
                    {notice.pinned ? <span className="status-chip pinned-chip">Pinned</span> : null}
                    {notice.status && notice.status !== "Pinned" ? <span className={`status-chip ${notice.status.toLowerCase()}-chip`}>{notice.status}</span> : null}
                    {!notice.pinned && !notice.status ? <span className="muted-text">—</span> : null}
                  </div>
                </td>
                <td>
                  <div className="row-actions">
                    <button className="text-button" type="button" disabled={offline} title={offline ? "Unavailable while offline" : undefined} onClick={() => onPin(notice)}>{notice.pinned ? "Unpin" : "Pin"}</button>
                    <button className="text-button" type="button" disabled={offline} title={offline ? "Unavailable while offline" : undefined} onClick={() => onVerify(notice)}>{notice.status === "Verified" ? "Unverify" : "Mark verified"}</button>
                    <button className="text-button delete-action" type="button" disabled={offline} title={offline ? "Unavailable while offline" : undefined} onClick={() => onDelete(notice)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="desk-footer">
        <span>{notices.length} notices</span>
      </div>
    </section>
  );
}

export default function App() {
  const { urlState, updateUrl } = useUrlState();
  const {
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
  } = useNotices();
  const [browserOffline, setBrowserOffline] = useState(() => !window.navigator.onLine);
  const offline = browserOffline || apiUnavailable;
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const drawerTriggerRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedNotice = notices.find((notice) => notice.id === urlState.id);

  useEffect(() => {
    const updateNetworkState = () => setBrowserOffline(!window.navigator.onLine);
    window.addEventListener("online", updateNetworkState);
    window.addEventListener("offline", updateNetworkState);
    return () => {
      window.removeEventListener("online", updateNetworkState);
      window.removeEventListener("offline", updateNetworkState);
    };
  }, []);

  useEffect(() => {
    if (urlState.id && !notices.some((notice) => notice.id === urlState.id)) {
      updateUrl({ id: "" }, "replace");
    }
  }, [notices, urlState.id]);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  const notify = (text: string, undo?: () => void) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ text, undo });
    toastTimerRef.current = setTimeout(() => setToast(null), undo ? 5000 : 3000);
  };

  const openNotice = (notice: Notice, trigger: HTMLElement) => {
    drawerTriggerRef.current = trigger;
    updateUrl({ id: notice.id });
  };

  const closeNotice = () => updateUrl({ id: "" }, "replace");

  const handleReminder = (notice: Notice) => {
    const enabled = !reminders.has(notice.id);
    toggleReminder(notice.id);
    notify(enabled ? "Reminder set for event day." : "Reminder turned off.");
  };

  const handleShare = async (notice: Notice) => {
    const text = [notice.title, fullDateTime(notice.eventDate, notice.allDay), notice.location, notice.summary, `Source: ${notice.source}`]
      .filter(Boolean)
      .join("\n");
    try {
      await window.navigator.clipboard.writeText(text);
      notify("Share text copied.");
    } catch {
      notify("Could not copy share text. Check clipboard permissions.");
    }
  };

  const selectTab = (tab: AppTab) => updateUrl({ tab, id: "" });

  const selectedCategory = NOTICE_CATEGORIES.includes(urlState.cat as NoticeCategory) ? urlState.cat : "";

  function updateFromDesk(
    notice: Notice,
    update: Partial<Pick<Notice, "pinned" | "status">>,
  ) {
    void updateNotice(notice.id, update).catch(() => {
      notify("Could not save the notice changes.");
    });
  }

  async function deleteWithUndo(notice: Notice) {
    try {
      await deleteNotice(notice.id);
      notify("Notice deleted.", () => {
        void restoreNotice(notice)
          .then(() => notify("Notice restored."))
          .catch(() => notify("Could not restore the notice."));
      });
    } catch {
      notify("Could not delete the notice.");
    }
  }

  async function submitNotice(notice: NewNotice) {
    try {
      await addNotice(notice);
      setModalOpen(false);
      notify("Notice added.");
    } catch {
      notify("Could not add the notice.");
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="wordmark" href="/" onClick={(event) => { event.preventDefault(); selectTab("feed"); }}>Notara</a>
        <nav className="main-tabs" aria-label="Main navigation">
          {([
            ["feed", "Feed"],
            ["calendar", "Calendar"],
            ["cr", "CR Desk"],
          ] as const).map(([tab, label]) => (
            <button key={tab} type="button" className={`nav-tab ${urlState.tab === tab ? "nav-tab-active" : ""}`} aria-current={urlState.tab === tab ? "page" : undefined} onClick={() => selectTab(tab)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="topbar-tools">
          <label className="search-field">
            <svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg>
            <input value={urlState.q} onChange={(event) => updateUrl({ q: event.target.value }, "replace")} placeholder="Search notices" aria-label="Search notices" />
            {urlState.q ? <button className="search-clear" type="button" onClick={() => updateUrl({ q: "" }, "replace")} aria-label="Clear search">×</button> : null}
          </label>
          {offline ? <span className="offline-label">Offline</span> : null}
        </div>
      </header>

      <main className="main-content">
        <div className="page-meta">
          <p>Campus notices, all in one place.</p>
          <span className="sync-label">Last synced · 8:00 AM</span>
        </div>
        {error ? (
          <div className="offline-note api-error" role="alert">
            <span>{error}</span>
            <button type="button" className="text-button" disabled={loading} onClick={() => void retry()}>
              Retry
            </button>
          </div>
        ) : null}
        {loading && !hasLoaded ? <p className="muted-text" role="status">Loading notices…</p> : null}
        {hasLoaded && urlState.tab === "feed" ? (
          <FeedView
            notices={notices}
            reminders={reminders}
            category={selectedCategory}
            query={urlState.q}
            onCategory={(cat) => updateUrl({ cat })}
            onClearFilters={() => updateUrl({ cat: "", q: "" }, "replace")}
            onOpen={openNotice}
            onToggleReminder={handleReminder}
          />
        ) : null}
        {hasLoaded && urlState.tab === "calendar" ? (
          <CalendarView
            notices={notices}
            selectedDate={urlState.date || localDateKey(new Date())}
            onDate={(date) => updateUrl({ date }, "replace")}
            onOpen={openNotice}
          />
        ) : null}
        {hasLoaded && urlState.tab === "cr" ? (
          <DeskView
            notices={notices}
            offline={offline}
            onAdd={() => setModalOpen(true)}
            onPin={(notice) => updateFromDesk(notice, { pinned: !notice.pinned })}
            onVerify={(notice) => updateFromDesk(notice, { status: notice.status === "Verified" ? undefined : "Verified" })}
            onDelete={deleteWithUndo}
          />
        ) : null}
        <footer className="app-footer">
          <span>Notara · campus notices</span>
        </footer>
      </main>

      {selectedNotice ? (
        <NoticeDrawer
          notice={selectedNotice}
          reminders={reminders}
          onClose={closeNotice}
          onToggleReminder={handleReminder}
          onShare={handleShare}
          returnFocusRef={drawerTriggerRef}
          notify={notify}
        />
      ) : null}
      {modalOpen ? (
        <Modal
          offline={offline}
          onClose={() => setModalOpen(false)}
          onSubmit={submitNotice}
        />
      ) : null}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast ? (
          <div className="toast-message">
            <span>{toast.text}</span>
            {toast.undo ? <button type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
