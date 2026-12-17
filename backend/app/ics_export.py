from datetime import date, datetime, timedelta, timezone

from icalendar import Calendar, Event

from app.models import Notice


def notice_to_ics(notice: Notice) -> bytes:
    calendar = Calendar()
    calendar.add("prodid", "-//Notara//Campus Notices//EN")
    calendar.add("version", "2.0")
    calendar.add("calscale", "GREGORIAN")

    event = Event()
    event.add("uid", f"notara-{notice.id}@notara")
    event.add("dtstamp", datetime.now(timezone.utc))

    if notice.all_day:
        start_day = date.fromisoformat(notice.event_date[:10])
        end_day = (
            date.fromisoformat(notice.end_date[:10])
            if notice.end_date is not None
            else start_day + timedelta(days=1)
        )
        event.add("dtstart", start_day)
        event.add("dtend", end_day)
    else:
        start = datetime.fromisoformat(notice.event_date).astimezone(timezone.utc)
        end = (
            datetime.fromisoformat(notice.end_date).astimezone(timezone.utc)
            if notice.end_date is not None
            else start + timedelta(hours=1)
        )
        event.add("dtstart", start)
        event.add("dtend", end)

    event.add("summary", notice.title)
    event.add("description", f"{notice.body}\nSource: {notice.source}")
    if notice.location:
        event.add("location", notice.location)

    calendar.add_component(event)
    return bytes(calendar.to_ical())
