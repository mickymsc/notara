from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import Engine
from sqlmodel import Session, select

from app.db import configure_database, create_db_and_tables
from app.models import Notice
from app.routers import notices
from app.seed import build_seed_notices


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_ignore_empty=True,
    )

    allowed_origins: str = "http://localhost:5173"
    database_url: str = "sqlite:///./notara.db"


settings = Settings()

allowed_origins = [
    origin.strip() for origin in settings.allowed_origins.split(",") if origin.strip()
]

@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    initialize_database()
    yield


app = FastAPI(title="Notara API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def initialize_database(database_engine: Engine | None = None) -> None:
    if database_engine is None:
        database_engine = configure_database(settings.database_url)
    create_db_and_tables(database_engine)
    with Session(database_engine) as session:
        has_notices = session.exec(select(Notice.id).limit(1)).first() is not None
        if not has_notices:
            session.add_all(build_seed_notices(datetime.now().astimezone()))
            session.commit()


app.include_router(notices.router, prefix="/api")
