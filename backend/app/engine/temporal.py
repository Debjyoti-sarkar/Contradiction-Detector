from __future__ import annotations

from dataclasses import dataclass
from datetime import timezone

from app.engine.normalization import normalize_text
from app.schemas.models import ExtractedClaim, TemporalPrecision


@dataclass(frozen=True)
class TemporalAlignment:
    compatible: bool
    score: float
    explanation: str
    precise_overlap: bool = False
    overlapping_intervals: bool = False


def _as_utc(value):
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def compare_time(left: ExtractedClaim, right: ExtractedClaim) -> TemporalAlignment:
    if left.start_time and left.end_time and right.start_time and right.end_time:
        left_start, left_end = _as_utc(left.start_time), _as_utc(left.end_time)
        right_start, right_end = _as_utc(right.start_time), _as_utc(right.end_time)
        if left_end < right_start or right_end < left_start:
            return TemporalAlignment(
                False, 0.0, "The stated time intervals do not overlap."
            )
        return TemporalAlignment(
            True,
            1.0 if (
                left.temporal_precision == TemporalPrecision.EXACT
                and right.temporal_precision == TemporalPrecision.EXACT
            ) else 0.7,
            "The stated time intervals overlap after timezone normalization.",
            precise_overlap=(
                left.temporal_precision == TemporalPrecision.EXACT
                and right.temporal_precision == TemporalPrecision.EXACT
            ),
            overlapping_intervals=True,
        )

    if left.event_date and right.event_date and left.event_date != right.event_date:
        return TemporalAlignment(False, 0.0, "The statements identify different calendar dates.")

    left_period = normalize_text(left.time_period)
    right_period = normalize_text(right.time_period)
    if left_period and right_period and left_period == right_period:
        return TemporalAlignment(
            True,
            0.85 if TemporalPrecision.APPROXIMATE in (left.temporal_precision, right.temporal_precision) else 0.95,
            "Both statements identify the same time period.",
        )

    if left.event_date and right.event_date:
        return TemporalAlignment(
            True,
            0.85,
            "Both statements identify the same date; exact overlap is not specified.",
        )

    if left.event and right.event and normalize_text(left.event) == normalize_text(right.event):
        precision = min(
            _precision_value(left.temporal_precision),
            _precision_value(right.temporal_precision),
        )
        return TemporalAlignment(
            True,
            precision,
            "The extracted event references match, but the transcript provides limited timing detail.",
        )

    return TemporalAlignment(
        True,
        0.45,
        "The available timing is incomplete; temporal alignment remains uncertain.",
    )


def _precision_value(precision: TemporalPrecision) -> float:
    return {
        TemporalPrecision.EXACT: 0.9,
        TemporalPrecision.APPROXIMATE: 0.7,
        TemporalPrecision.BROAD: 0.55,
        TemporalPrecision.UNKNOWN: 0.4,
    }[precision]
