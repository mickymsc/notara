from datetime import datetime

from pydantic import field_validator
from sqlmodel import SQLModel

from app.models import NoticeCategory, NoticeStatus


def validate_iso_datetime(value: str) -> str:
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as error:
        raise ValueError("must be an ISO 8601 datetime") from error
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError("must include a UTC offset")
    return value


class CreateNoticeInput(SQLModel):
    title: str
    summary: str
    body: str
    category: NoticeCategory
    event_date: str
    end_date: str | None = None
    all_day: bool = False
    location: str | None = None
    mode: str | None = None
    source: str
    source_url: str | None = None
    status: NoticeStatus | None = None
    is_special_occasion: bool = False
    pinned: bool = False

    @field_validator("event_date")
    @classmethod
    def event_date_has_offset(cls, value: str) -> str:
        return validate_iso_datetime(value)

    @field_validator("end_date")
    @classmethod
    def end_date_has_offset(cls, value: str | None) -> str | None:
        return validate_iso_datetime(value) if value is not None else None


class PatchNoticeInput(SQLModel):
    pinned: bool = False
    status: NoticeStatus | None = None
