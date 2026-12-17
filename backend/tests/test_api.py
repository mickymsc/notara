from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from re import fullmatch

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine, select

from app.db import configure_database, get_session
from app.main import app, initialize_database, settings
from app.models import Notice
from app.seed import build_seed_notices


@pytest.fixture
def api_client(tmp_path: Path) -> Iterator[TestClient]:
    test_engine = create_engine(
        f"sqlite:///{tmp_path / 'notara-test.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(test_engine)
    with Session(test_engine) as session:
        session.add_all(build_seed_notices(datetime.now().astimezone()))
        session.commit()

    def get_test_session() -> Iterator[Session]:
        with Session(test_engine) as session:
            yield session

    app.dependency_overrides[get_session] = get_test_session
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_health_returns_ok(api_client: TestClient) -> None:
    response = api_client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_list_notices_filters_by_category_and_case_insensitive_query(
    api_client: TestClient,
) -> None:
    all_notices = api_client.get("/api/notices")
    exam_notices = api_client.get("/api/notices", params={"category": "Exams"})
    matching_notices = api_client.get("/api/notices", params={"q": "eXaM"})

    assert all_notices.status_code == 200
    assert len(all_notices.json()) == 12
    assert exam_notices.status_code == 200
    assert exam_notices.json()
    assert all(notice["category"] == "Exams" for notice in exam_notices.json())
    assert matching_notices.status_code == 200
    assert matching_notices.json()
    assert all(
        "exam" in f"{notice['title']} {notice['summary']}".lower()
        for notice in matching_notices.json()
    )


def test_create_patch_delete_and_get_notice(api_client: TestClient) -> None:
    payload = {
        "title": "Student research symposium",
        "summary": "Registration is open to all departments.",
        "body": "Submit abstracts to the academic office before the deadline.",
        "category": "Events",
        "event_date": datetime.now().astimezone().isoformat(),
        "all_day": False,
        "location": "Main Seminar Hall",
        "source": "Academic Office",
    }

    created = api_client.post("/api/notices", json=payload)

    assert created.status_code == 201
    notice = created.json()
    assert fullmatch(r"[0-9a-f]{32}", notice["id"])
    assert notice["title"] == payload["title"]
    assert notice["pinned"] is False

    patched = api_client.patch(
        f"/api/notices/{notice['id']}",
        json={"pinned": True, "status": "Verified"},
    )
    assert patched.status_code == 200
    assert patched.json()["pinned"] is True
    assert patched.json()["status"] == "Verified"

    cleared_status = api_client.patch(
        f"/api/notices/{notice['id']}",
        json={"status": None},
    )
    assert cleared_status.status_code == 200
    assert cleared_status.json()["status"] is None

    fetched = api_client.get(f"/api/notices/{notice['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == notice["id"]

    deleted = api_client.delete(f"/api/notices/{notice['id']}")
    assert deleted.status_code == 204
    assert api_client.get(f"/api/notices/{notice['id']}").status_code == 404


def test_ics_endpoint_returns_calendar_attachment(api_client: TestClient) -> None:
    response = api_client.get("/api/notices/seed-01/ics")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/calendar")
    assert response.headers["content-disposition"] == (
        'attachment; filename="notara-seed-01.ics"'
    )
    assert response.content.startswith(b"BEGIN:VCALENDAR\r\n")


def test_startup_initializes_and_seeds_an_empty_database(tmp_path: Path) -> None:
    test_engine = create_engine(
        f"sqlite:///{tmp_path / 'startup-test.db'}",
        connect_args={"check_same_thread": False},
    )
    try:
        initialize_database(test_engine)
        with Session(test_engine) as session:
            assert len(session.exec(select(Notice)).all()) == 12

        initialize_database(test_engine)
        with Session(test_engine) as session:
            assert len(session.exec(select(Notice)).all()) == 12
    finally:
        test_engine.dispose()


def test_app_lifespan_and_openapi_use_configured_database(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database_url = f"sqlite:///{tmp_path / 'lifespan-test.db'}"
    monkeypatch.setattr(settings, "database_url", database_url)

    with TestClient(app) as client:
        assert client.get("/docs").status_code == 200
        assert len(client.get("/api/notices").json()) == 12
        calendar = client.get("/api/notices/seed-01/ics")
        assert calendar.content.startswith(b"BEGIN:VCALENDAR\r\n")

        schema = client.get("/openapi.json").json()
        assert "/api/health" in schema["paths"]
        assert "/api/notices" in schema["paths"]
        assert "/api/notices/{notice_id}" in schema["paths"]
        assert "/api/notices/{notice_id}/ics" in schema["paths"]

    configure_database(database_url).dispose()
