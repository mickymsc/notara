from typing import Literal

from sqlalchemy import Column, String
from sqlmodel import Field, SQLModel

NoticeCategory = Literal[
    "Exams",
    "Placements",
    "Workshops",
    "Events",
    "Extracurricular",
    "Holidays",
    "Other",
]
NoticeStatus = Literal["Updated", "Pinned", "Verified"]


class Notice(SQLModel, table=True):
    id: str = Field(primary_key=True)
    title: str = Field(index=True, max_length=200)
    summary: str
    body: str
    category: NoticeCategory = Field(
        sa_column=Column(String(32), nullable=False, index=True)
    )
    event_date: str
    end_date: str | None = Field(default=None)
    all_day: bool = False
    location: str | None = Field(default=None)
    mode: str | None = Field(default=None)
    source: str
    source_url: str | None = Field(default=None)
    status: NoticeStatus | None = Field(
        default=None,
        sa_column=Column(String(16), nullable=True),
    )
    is_special_occasion: bool = False
    pinned: bool = False
