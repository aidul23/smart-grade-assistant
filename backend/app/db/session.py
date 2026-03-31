from __future__ import annotations

from typing import Generator

from sqlalchemy import text
from sqlmodel import Session, SQLModel, create_engine

from app.core.config import get_settings


settings = get_settings()

# SQLite needs check_same_thread disabled for typical FastAPI patterns.
engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if settings.database_url.startswith("sqlite") else {},
)


def init_db() -> None:
    # Import models so SQLModel metadata is populated.
    # (Without this, create_all() would produce no tables.)
    import app.models  # noqa: F401

    SQLModel.metadata.create_all(engine)
    _apply_sqlite_safe_migrations()


def _apply_sqlite_safe_migrations() -> None:
    if not settings.database_url.startswith("sqlite"):
        return

    migrations: dict[str, list[str]] = {
        "question": [
            "ALTER TABLE question ADD COLUMN course_context VARCHAR",
            "ALTER TABLE question ADD COLUMN topic VARCHAR",
            "ALTER TABLE question ADD COLUMN model_answer VARCHAR",
        ],
        "rubric": [
            "ALTER TABLE rubric ADD COLUMN status VARCHAR DEFAULT 'draft'",
        ],
        "rubriccriterion": [
            "ALTER TABLE rubriccriterion ADD COLUMN keywords_expected JSON",
            "ALTER TABLE rubriccriterion ADD COLUMN partial_credit_rules JSON",
        ],
        "evaluation": [
            "ALTER TABLE evaluation ADD COLUMN review_category VARCHAR DEFAULT 'none'",
        ],
        "submissionanswerevaluationstatus": [
            "ALTER TABLE submissionanswerevaluationstatus ADD COLUMN review_category VARCHAR",
        ],
        "assessment": [
            "ALTER TABLE assessment ADD COLUMN course_id INTEGER",
        ],
    }

    with engine.begin() as conn:
        for table, alters in migrations.items():
            try:
                rows = conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
                existing_cols = {r[1] for r in rows}
            except Exception:
                continue

            for alter in alters:
                col_name = alter.split("ADD COLUMN", 1)[1].strip().split(" ", 1)[0]
                if col_name in existing_cols:
                    continue
                try:
                    conn.execute(text(alter))
                    existing_cols.add(col_name)
                except Exception:
                    # keep startup resilient for local MVP runs
                    pass


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session

