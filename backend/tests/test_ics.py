from datetime import datetime, timezone

from app.ics_export import notice_to_ics
from app.models import Notice


def make_notice(**updates: object) -> Notice:
    values: dict[str, object] = {
        "id": "test-notice",
        "title": "Exam, review; final",
        "summary": "Bring notes",
        "body": "First line\nSecond, line; with slash \\",
        "category": "Exams",
        "event_date": "2026-06-21T09:00:00+05:30",
        "all_day": False,
        "location": "Hall A, South",
        "source": "Exam Cell",
    }
    values.update(updates)
    return Notice.model_validate(values)


def test_timed_event_exports_valid_escaped_icalendar() -> None:
    output = notice_to_ics(make_notice())

    assert output.startswith(b"BEGIN:VCALENDAR\r\n")
    assert b"PRODID:-//Notara//Campus Notices//EN\r\n" in output
    assert b"VERSION:2.0\r\n" in output
    assert b"BEGIN:VEVENT\r\n" in output
    assert b"UID:notara-test-notice@notara\r\n" in output
    assert b"DTSTART:20260621T033000Z\r\n" in output
    assert b"DTEND:20260621T043000Z\r\n" in output
    assert b"SUMMARY:Exam\\, review\\; final\r\n" in output
    assert b"LOCATION:Hall A\\, South\r\n" in output
    assert (
        b"DESCRIPTION:First line\\nSecond\\, line\\; with slash \\\\\\nSource: Exam Cell\r\n"
        in output
    )
    assert not any(
        line.endswith(b"\n") and not line.endswith(b"\r\n")
        for line in output.splitlines(keepends=True)
    )
    assert output.endswith(b"END:VCALENDAR\r\n")


def test_all_day_event_uses_date_values_and_next_day_end() -> None:
    output = notice_to_ics(
        make_notice(all_day=True, event_date="2026-06-21T00:00:00+05:30")
    )

    assert b"DTSTART;VALUE=DATE:20260621\r\n" in output
    assert b"DTEND;VALUE=DATE:20260622\r\n" in output


def test_event_end_date_and_timestamp_are_timezone_aware() -> None:
    notice = make_notice(
        end_date="2026-06-21T11:30:00+05:30",
    )
    output = notice_to_ics(notice)

    assert b"DTEND:20260621T060000Z\r\n" in output
    assert b"DTSTAMP:" in output
    parsed_timestamp = output.split(b"DTSTAMP:", maxsplit=1)[1][:16]
    timestamp = datetime.strptime(parsed_timestamp.decode(), "%Y%m%dT%H%M%SZ").replace(
        tzinfo=timezone.utc
    )
    assert abs((datetime.now(timezone.utc) - timestamp).total_seconds()) < 2
