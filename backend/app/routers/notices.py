from typing import cast
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import or_
from sqlalchemy.orm.attributes import InstrumentedAttribute
from sqlmodel import Session, select

from app.db import get_session
from app.ics_export import notice_to_ics
from app.models import Notice, NoticeCategory
from app.schemas import CreateNoticeInput, PatchNoticeInput

router = APIRouter()


@router.get("/notices", response_model=list[Notice])
def list_notices(
    category: NoticeCategory | None = Query(default=None),
    q: str | None = Query(default=None),
    session: Session = Depends(get_session),
) -> list[Notice]:
    statement = select(Notice)
    if category is not None:
        statement = statement.where(Notice.category == category)
    if q is not None and q.strip():
        escaped_query = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped_query}%"
        title_column = cast(InstrumentedAttribute[str], Notice.title)
        summary_column = cast(InstrumentedAttribute[str], Notice.summary)
        statement = statement.where(
            or_(
                title_column.ilike(pattern, escape="\\"),
                summary_column.ilike(pattern, escape="\\"),
            )
        )
    pinned_column = cast(InstrumentedAttribute[bool], Notice.pinned)
    event_date_column = cast(InstrumentedAttribute[str], Notice.event_date)
    statement = statement.order_by(pinned_column.desc(), event_date_column)
    return list(session.exec(statement).all())


@router.get("/notices/{notice_id}", response_model=Notice)
def get_notice(notice_id: str, session: Session = Depends(get_session)) -> Notice:
    notice = session.get(Notice, notice_id)
    if notice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
    return notice


@router.post("/notices", response_model=Notice, status_code=status.HTTP_201_CREATED)
def create_notice(
    payload: CreateNoticeInput,
    session: Session = Depends(get_session),
) -> Notice:
    notice = Notice(
        id=uuid4().hex,
        title=payload.title,
        summary=payload.summary,
        body=payload.body,
        category=payload.category,
        event_date=payload.event_date,
        end_date=payload.end_date,
        all_day=payload.all_day,
        location=payload.location,
        mode=payload.mode,
        source=payload.source,
        source_url=payload.source_url,
        status=payload.status,
        is_special_occasion=payload.is_special_occasion,
        pinned=payload.pinned,
    )
    session.add(notice)
    session.commit()
    session.refresh(notice)
    return notice


@router.patch("/notices/{notice_id}", response_model=Notice)
def patch_notice(
    notice_id: str,
    payload: PatchNoticeInput,
    session: Session = Depends(get_session),
) -> Notice:
    notice = session.get(Notice, notice_id)
    if notice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")

    if "pinned" in payload.model_fields_set:
        notice.pinned = payload.pinned
    if "status" in payload.model_fields_set:
        notice.status = payload.status

    session.add(notice)
    session.commit()
    session.refresh(notice)
    return notice


@router.delete("/notices/{notice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notice(notice_id: str, session: Session = Depends(get_session)) -> Response:
    notice = session.get(Notice, notice_id)
    if notice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
    session.delete(notice)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/notices/{notice_id}/ics")
def export_notice_ics(notice_id: str, session: Session = Depends(get_session)) -> Response:
    notice = session.get(Notice, notice_id)
    if notice is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notice not found")
    return Response(
        content=notice_to_ics(notice),
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="notara-{notice.id}.ics"'},
    )
