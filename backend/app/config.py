from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def _float_env(name: str, default: float) -> float:
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return float(value)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be a number") from exc


def _int_env(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return int(value)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc


@dataclass(frozen=True)
class Settings:
    version: str
    gemini_api_key: str | None
    gemini_model: str
    gemini_timeout_seconds: float
    max_transcript_chars: int
    max_request_bytes: int
    high_priority_threshold: float
    medium_priority_threshold: float
    review_store_ttl_seconds: int
    review_store_max_items: int
    cors_origins: tuple[str, ...]


def get_settings() -> Settings:
    high_threshold = _float_env("HIGH_PRIORITY_THRESHOLD", 0.8)
    medium_threshold = _float_env("MEDIUM_PRIORITY_THRESHOLD", 0.6)
    if not 0 <= medium_threshold < high_threshold <= 1:
        raise RuntimeError(
            "Priority thresholds must satisfy 0 <= medium < high <= 1"
        )

    max_transcript_chars = _int_env("MAX_TRANSCRIPT_CHARS", 100_000)
    if max_transcript_chars < 1:
        raise RuntimeError("MAX_TRANSCRIPT_CHARS must be positive")
    timeout_seconds = _float_env("GEMINI_TIMEOUT_SECONDS", 45.0)
    if timeout_seconds <= 0:
        raise RuntimeError("GEMINI_TIMEOUT_SECONDS must be positive")
    review_store_ttl_seconds = _int_env("REVIEW_STORE_TTL_SECONDS", 3600)
    if review_store_ttl_seconds < 0:
        raise RuntimeError("REVIEW_STORE_TTL_SECONDS cannot be negative")
    review_store_max_items = _int_env("REVIEW_STORE_MAX_ITEMS", 100)
    if review_store_max_items < 1:
        raise RuntimeError("REVIEW_STORE_MAX_ITEMS must be positive")

    cors_origins = tuple(
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    )
    return Settings(
        version=os.getenv("APP_VERSION", "0.1.0"),
        gemini_api_key=(
            os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or None
        ),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        gemini_timeout_seconds=timeout_seconds,
        max_transcript_chars=max_transcript_chars,
        max_request_bytes=max_transcript_chars * 4 + 20_000,
        high_priority_threshold=high_threshold,
        medium_priority_threshold=medium_threshold,
        review_store_ttl_seconds=review_store_ttl_seconds,
        review_store_max_items=review_store_max_items,
        cors_origins=cors_origins,
    )


settings = get_settings()
