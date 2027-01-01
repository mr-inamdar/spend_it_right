"""Database configuration and SQLAlchemy session management (SQLite & PostgreSQL ready)."""

import os
import time
from pathlib import Path
from typing import Generator

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

load_dotenv()

_raw_db_url = os.getenv("DATABASE_URL", "sqlite:///./spend_it_right.db").strip()
# Render PostgreSQL URLs sometimes use the legacy postgres:// scheme unsupported by SQLAlchemy 2.x
if _raw_db_url.startswith("postgres://"):
    DATABASE_URL = _raw_db_url.replace("postgres://", "postgresql://", 1)
else:
    DATABASE_URL = _raw_db_url

if DATABASE_URL.startswith("sqlite:///"):
    _sqlite_path = DATABASE_URL.removeprefix("sqlite:///")
    if _sqlite_path and _sqlite_path != ":memory:":
        Path(_sqlite_path).parent.mkdir(parents=True, exist_ok=True)

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def _migrate_sqlite_campaigns() -> None:
    """Idempotently add Phase 3 campaign management columns to existing SQLite tables."""
    if not DATABASE_URL.startswith("sqlite"):
        return

    new_columns = {
        "brand_name": "VARCHAR(120) NOT NULL DEFAULT ''",
        "product_service": "VARCHAR(160) NOT NULL DEFAULT ''",
        "description": "TEXT NOT NULL DEFAULT ''",
        "objective": "VARCHAR(60) NOT NULL DEFAULT 'Brand Awareness'",
        "target_location": "VARCHAR(160) NOT NULL DEFAULT ''",
        "preferred_platform": "VARCHAR(60) NOT NULL DEFAULT 'Instagram'",
        "start_date": "DATE",
        "end_date": "DATE",
        "updated_at": "DATETIME",
    }

    with engine.begin() as conn:
        existing_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(campaigns)")).fetchall()
        }
        if not existing_cols:
            return
        for col_name, col_def in new_columns.items():
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE campaigns ADD COLUMN {col_name} {col_def}"))


def _migrate_sqlite_influencers() -> None:
    """Idempotently add avg_likes and avg_comments columns to existing SQLite influencers table."""
    if not DATABASE_URL.startswith("sqlite"):
        return

    new_columns = {
        "avg_likes": "INTEGER",
        "avg_comments": "INTEGER",
    }

    with engine.begin() as conn:
        existing_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(influencers)")).fetchall()
        }
        if not existing_cols:
            return
        for col_name, col_def in new_columns.items():
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE influencers ADD COLUMN {col_name} {col_def}"))


def init_db() -> None:
    """Create database tables if they do not exist and apply safe schema migrations."""
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_campaigns()
    _migrate_sqlite_influencers()


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_connection() -> dict:
    """Verify live database connectivity and measure query latency."""
    start = time.perf_counter()
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "status": "connected",
            "dialect": engine.dialect.name,
            "latency_ms": latency_ms,
        }
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "status": "error",
            "dialect": engine.dialect.name,
            "latency_ms": latency_ms,
            "error": str(exc),
        }
