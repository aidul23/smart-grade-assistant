from __future__ import annotations

from app.db.session import init_db as _init_db


def init_db() -> None:
    _init_db()

