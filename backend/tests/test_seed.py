from datetime import date, datetime, timedelta, timezone

from app.seed import build_seed_notices


def test_seed_notices_cover_categories_dates_and_statuses() -> None:
    now = datetime(2026, 6, 15, 11, 30, tzinfo=timezone(timedelta(hours=5, minutes=30)))
    notices = build_seed_notices(now)

    assert len(notices) == 12
    assert len({notice.id for notice in notices}) == 12
    assert [notice.id for notice in notices] == [f"seed-{index:02}" for index in range(1, 13)]
    today_count = sum(
        datetime.fromisoformat(notice.event_date).date() == now.date()
        for notice in notices
    )
    assert today_count == 2
    assert {notice.category for notice in notices} == {
        "Exams",
        "Placements",
        "Workshops",
        "Events",
        "Extracurricular",
        "Holidays",
        "Other",
    }
    assert sum(notice.pinned for notice in notices) == 2
    assert any(notice.status == "Verified" for notice in notices)
    assert any(notice.status == "Updated" for notice in notices)
    assert any(
        notice.is_special_occasion and notice.category == "Holidays"
        for notice in notices
    )
    assert all(
        datetime.fromisoformat(notice.event_date).utcoffset() is not None
        for notice in notices
    )


def test_seed_notices_are_deterministic_and_use_relative_days() -> None:
    now = datetime(2026, 12, 17, 8, 0, tzinfo=timezone.utc)

    first = build_seed_notices(now)
    second = build_seed_notices(now)

    assert [notice.model_dump() for notice in first] == [notice.model_dump() for notice in second]
    dates = {notice.id: date.fromisoformat(notice.event_date[:10]) for notice in first}
    assert dates["seed-03"] - now.date() == timedelta(days=2)
    assert dates["seed-04"] - now.date() == timedelta(days=4)
    assert dates["seed-05"] - now.date() == timedelta(days=6)
