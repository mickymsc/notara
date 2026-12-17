import os
from collections.abc import Iterator

from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

engine: Engine | None = None


def configure_database(database_url: str) -> Engine:
    global engine
    if engine is None or str(engine.url) != database_url:
        if engine is not None:
            engine.dispose()
        connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
        engine = create_engine(database_url, connect_args=connect_args)
    return engine


def create_db_and_tables(database_engine: Engine) -> None:
    SQLModel.metadata.create_all(database_engine)


def get_engine() -> Engine:
    if engine is None:
        return configure_database(os.environ.get("DATABASE_URL", "sqlite:///./notara.db"))
    return engine


def get_session() -> Iterator[Session]:
    with Session(get_engine()) as session:
        yield session
