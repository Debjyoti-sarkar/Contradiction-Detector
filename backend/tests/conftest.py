from __future__ import annotations

from datetime import date, datetime

from app.schemas.models import (
    ExtractedClaim,
    Modality,
    Polarity,
    SpeakerRole,
    TemporalPrecision,
)


def make_claim(
    quote: str,
    *,
    predicate: str,
    object: str | None,
    polarity: Polarity = Polarity.POSITIVE,
    subject: str = "witness",
    event: str | None = "same incident",
    event_date: date | None = date(2023, 3, 14),
    time_period: str | None = "evening",
    start_time: datetime | None = None,
    end_time: datetime | None = None,
    temporal_precision: TemporalPrecision = TemporalPrecision.EXACT,
    modality: Modality = Modality.DEFINITE,
    scope: str | None = None,
    location_scope: str | None = None,
    people_involved: list[str] | None = None,
    speaker_role: SpeakerRole = SpeakerRole.WITNESS,
    source_context: str | None = None,
) -> ExtractedClaim:
    return ExtractedClaim(
        speaker="Witness",
        speaker_role=speaker_role,
        exact_quote=quote,
        subject=subject,
        predicate=predicate,
        object=object,
        polarity=polarity,
        event=event,
        event_date=event_date,
        time_period=time_period,
        start_time=start_time,
        end_time=end_time,
        temporal_precision=temporal_precision,
        modality=modality,
        scope=scope,
        location_scope=location_scope,
        people_involved=people_involved or [],
        source_context=source_context,
    )
