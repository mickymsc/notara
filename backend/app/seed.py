import argparse
from datetime import datetime, time, timedelta

from sqlmodel import Session, SQLModel

from app.models import Notice


def build_seed_notices(now: datetime) -> list[Notice]:
    local_now = now.astimezone() if now.tzinfo is None else now

    def event_date(days_from_today: int, hour: int = 9) -> str:
        day = local_now.date() + timedelta(days=days_from_today)
        scheduled = datetime.combine(
            day,
            time(hour=hour),
            tzinfo=local_now.tzinfo,
        )
        return scheduled.isoformat()

    return [
        Notice(
            id="seed-01",
            title="University closed for foundation day",
            summary="Academic and administrative offices will remain closed today.",
            body=(
                "The university will observe its annual foundation day. Classes and "
                "administrative services will resume on the next working day."
            ),
            category="Holidays",
            event_date=event_date(0, 0),
            all_day=True,
            source="Office of the Registrar",
            status="Verified",
            is_special_occasion=True,
            pinned=True,
        ),
        Notice(
            id="seed-02",
            title="Internal exam timetable published",
            summary="Second-year engineering exams begin in the morning session.",
            body=(
                "The internal examination timetable is available from the examination cell. "
                "Students should bring their college identity card and arrive at their "
                "assigned room 15 minutes before the examination."
            ),
            category="Exams",
            event_date=event_date(0, 10),
            all_day=False,
            location="Examination Block",
            source="Examination Cell",
        ),
        Notice(
            id="seed-03",
            title="Campus placement drive: Aster Systems",
            summary="Registration closes tomorrow; eligible final-year students may apply.",
            body=(
                "Aster Systems will conduct an on-campus recruitment drive for final-year "
                "students across eligible departments. Bring an updated resume and college "
                "ID. Check the placement portal for eligibility details."
            ),
            category="Placements",
            event_date=event_date(2, 9),
            all_day=False,
            location="Main Auditorium",
            source="Training and Placement Cell",
            pinned=True,
        ),
        Notice(
            id="seed-04",
            title="Python for data analysis workshop",
            summary="Hands-on introduction to notebooks, data cleaning, and visualisation.",
            body=(
                "The Department of Computer Science invites students to a practical workshop "
                "covering Python data types, tabular data cleaning, and exploratory analysis. "
                "Participants should bring a laptop."
            ),
            category="Workshops",
            event_date=event_date(4, 14),
            all_day=False,
            location="Computer Lab 2",
            mode="In person",
            source="Department of Computer Science",
        ),
        Notice(
            id="seed-05",
            title="Guest lecture: Designing resilient cities",
            summary="An open lecture on sustainable infrastructure and urban planning.",
            body=(
                "Join visiting faculty for a discussion on climate resilience, public "
                "transport, and inclusive urban design. Students from all departments are "
                "welcome."
            ),
            category="Events",
            event_date=event_date(6, 11),
            all_day=False,
            location="Seminar Hall A",
            source="Civil Engineering Department",
        ),
        Notice(
            id="seed-06",
            title="Inter-college badminton team trials",
            summary="Open trials for the university men's and women's teams.",
            body=(
                "Interested students should report in sports attire with their college ID. "
                "Selection will include singles and doubles play. The final squad will "
                "represent the university at the inter-college meet."
            ),
            category="Extracurricular",
            event_date=event_date(9, 8),
            all_day=False,
            location="Indoor Sports Complex",
            source="Department of Physical Education",
        ),
        Notice(
            id="seed-07",
            title="Library extended hours during exam preparation",
            summary="Reading rooms will remain open until 10 PM this week.",
            body=(
                "The central library extends its reading room hours to support exam "
                "preparation. Please carry your library card and follow the quiet-study "
                "guidelines."
            ),
            category="Other",
            event_date=event_date(12, 8),
            all_day=False,
            location="Central Library",
            source="University Library",
            status="Updated",
        ),
        Notice(
            id="seed-08",
            title="Semester project review schedule",
            summary="Department-wise review slots are now available.",
            body=(
                "Project groups should confirm their review slot with their faculty guide. "
                "Each group will have ten minutes for its presentation followed by questions. "
                "Updated schedules are posted outside department offices."
            ),
            category="Exams",
            event_date=event_date(16, 9),
            all_day=False,
            location="Department project rooms",
            source="Academic Office",
        ),
        Notice(
            id="seed-09",
            title="Alumni meet and networking evening",
            summary="Connect with graduates working across technology and public service.",
            body=(
                "The alumni association welcomes current students to an evening of short talks "
                "and informal networking. Registration is available through the student "
                "affairs office."
            ),
            category="Events",
            event_date=event_date(20, 17),
            all_day=False,
            location="Convention Centre",
            source="Alumni Association",
        ),
        Notice(
            id="seed-10",
            title="Resume clinic for graduating students",
            summary="Bring a draft resume for individual feedback from recruiters.",
            body=(
                "The placement cell is hosting short one-to-one resume reviews. Slots are "
                "limited and will be allotted in order of registration. Bring a printed copy "
                "of your latest resume."
            ),
            category="Placements",
            event_date=event_date(24, 13),
            all_day=False,
            location="Placement Cell",
            source="Training and Placement Cell",
        ),
        Notice(
            id="seed-11",
            title="Student innovation showcase",
            summary="Project teams can register prototypes for the annual showcase.",
            body=(
                "Students from all years are invited to present working prototypes, research "
                "posters, and community projects. Registration forms are available from the "
                "innovation centre."
            ),
            category="Workshops",
            event_date=event_date(28, 10),
            all_day=False,
            location="Innovation Centre",
            source="Centre for Innovation",
        ),
        Notice(
            id="seed-12",
            title="Bus pass renewal help desk",
            summary="Transport office staff will assist with semester pass renewals.",
            body=(
                "Students can verify documents and submit bus pass renewal forms at the help "
                "desk. Please bring a current student ID and a recent passport-size photograph."
            ),
            category="Other",
            event_date=event_date(32, 10),
            all_day=False,
            location="Student Services Centre",
            source="University Transport Office",
        ),
    ]


def reset_database() -> None:
    from app.db import configure_database, create_db_and_tables
    from app.main import settings

    database_engine = configure_database(settings.database_url)
    SQLModel.metadata.drop_all(database_engine)
    create_db_and_tables(database_engine)
    with Session(database_engine) as session:
        session.add_all(build_seed_notices(datetime.now().astimezone()))
        session.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Manage Notara demo seed data.")
    parser.add_argument("--reset", action="store_true", help="drop and recreate seed notices")
    arguments = parser.parse_args()
    if not arguments.reset:
        parser.error("pass --reset to drop and reseed the database")
    reset_database()


if __name__ == "__main__":
    main()
