from __future__ import annotations

import re
import unicodedata

from app.schemas.models import ExtractedClaim, SpeakerRole

_NON_WORD = re.compile(r"[^\w\s]", re.UNICODE)
_SPACE = re.compile(r"\s+")
_SUBJECT_ALIASES = {
    "i": "witness",
    "me": "witness",
    "myself": "witness",
    "the witness": "witness",
    "deponent": "witness",
}
_PREDICATE_ALIASES = {
    "being present": "presence_at",
    "presence": "presence_at",
    "located at": "presence_at",
    "physical presence": "presence_at",
    "absence": "absence_from",
    "not present": "absence_from",
    "left": "departure_from",
    "left location": "departure_from",
    "departure": "departure_from",
    "awareness of": "awareness",
    "prior knowledge": "awareness",
    "meeting in person": "meeting",
    "attendance at": "attendance",
    "ownership of": "ownership",
    "payment of": "payment",
    "possession of": "possession",
}


def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKC", value).casefold()
    normalized = _NON_WORD.sub(" ", normalized)
    return _SPACE.sub(" ", normalized).strip()


def normalize_subject(value: str | None) -> str:
    normalized = normalize_text(value)
    return _SUBJECT_ALIASES.get(normalized, normalized)


def normalize_predicate(value: str | None) -> str:
    normalized = normalize_text(value)
    return _PREDICATE_ALIASES.get(normalized, normalized.replace(" ", "_"))


def normalize_object(value: str | None) -> str:
    return normalize_text(value)


def is_witness_statement(claim: ExtractedClaim) -> bool:
    return claim.speaker_role == SpeakerRole.WITNESS


def claim_signature(claim: ExtractedClaim) -> tuple[str, ...]:
    return (
        normalize_text(claim.exact_quote),
        normalize_subject(claim.subject),
        normalize_predicate(claim.predicate),
        normalize_object(claim.object),
        claim.polarity.value,
        normalize_text(claim.event),
        claim.event_date.isoformat() if claim.event_date else "",
    )
