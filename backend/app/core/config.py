from __future__ import annotations

import os
from dataclasses import dataclass
from typing import List


def _parse_cors(origins: str) -> List[str]:
    return [o.strip() for o in origins.split(",") if o.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str
    database_url: str
    cors_origins: List[str]
    openai_api_key: str
    openai_model: str


def get_settings() -> Settings:
    app_name = os.getenv("APP_NAME", "smart-grade-assistant")
    database_url = os.getenv("DATABASE_URL", "sqlite:///./smart_grade_assistant.db")
    cors_origins_raw = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://localhost:8080,http://localhost:3000",
    )
    openai_api_key = os.getenv("OPENAI_API_KEY", "")
    openai_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    return Settings(
        app_name=app_name,
        database_url=database_url,
        cors_origins=_parse_cors(cors_origins_raw),
        openai_api_key=openai_api_key,
        openai_model=openai_model,
    )

