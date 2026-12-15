from __future__ import annotations

from app.engine.normalization import (
    normalize_object,
    normalize_predicate,
    normalize_subject,
    normalize_text,
)
from app.schemas.models import ExtractedClaim

_BROAD_OBJECT_CLASSES = {
    "any vehicle": {"vehicle", "car", "automobile", "truck", "motorcycle"},
    "vehicle": {"car", "automobile", "truck", "motorcycle"},
    "any phone": {"phone", "mobile phone", "cell phone"},
    "any invoice": {"invoice"},
}
_SINGLE_VALUE_PREDICATES = {
    "presence_at",
    "absence_from",
    "arrival_time",
    "departure_time",
    "bedtime",
    "sleep_time",
    "duration",
    "meeting",
    "attendance",
    "awareness",
    "payment",
    "receipt",
    "possession",
}
_LOCATION_PREDICATES = {"presence_at", "absence_from", "continuous_presence"}


def same_subject(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    left_subject = normalize_subject(left.subject)
    right_subject = normalize_subject(right.subject)
    return bool(left_subject and left_subject == right_subject)


def same_event(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    left_event = normalize_text(left.event)
    right_event = normalize_text(right.event)
    if left_event and right_event and left_event != right_event:
        return False
    return True


def same_relevant_people(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    left_people = {normalize_text(person) for person in left.people_involved}
    right_people = {normalize_text(person) for person in right.people_involved}
    if not left_people or not right_people:
        return True
    return bool(left_people.intersection(right_people))


def same_object(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    left_object = normalize_object(left.object)
    right_object = normalize_object(right.object)
    if not left_object or not right_object:
        return False
    if left_object == right_object:
        return True
    if left_object in _BROAD_OBJECT_CLASSES:
        return _belongs_to_class(right_object, _BROAD_OBJECT_CLASSES[left_object])
    if right_object in _BROAD_OBJECT_CLASSES:
        return same_object(right, left)
    return False


def _belongs_to_class(value: str, members: set[str]) -> bool:
    words = set(value.split())
    return any(
        value == member or member in words or value.endswith(f" {member}")
        for member in members
    )


def same_predicate(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    return normalize_predicate(left.predicate) == normalize_predicate(right.predicate)


def is_single_value_predicate(claim: ExtractedClaim) -> bool:
    return normalize_predicate(claim.predicate) in _SINGLE_VALUE_PREDICATES


def is_location_predicate(claim: ExtractedClaim) -> bool:
    return normalize_predicate(claim.predicate) in _LOCATION_PREDICATES


def location_scope_conflict(left: ExtractedClaim, right: ExtractedClaim) -> bool:
    left_scope = normalize_text(left.location_scope or left.scope)
    right_scope = normalize_text(right.location_scope or right.scope)
    if not left_scope or not right_scope:
        return False
    different_geographic_levels = (
        ("area" in left_scope and any(word in right_scope for word in ("building", "warehouse", "address")))
        or ("area" in right_scope and any(word in left_scope for word in ("building", "warehouse", "address")))
    )
    return different_geographic_levels


def is_continuous_presence_vs_departure(
    left: ExtractedClaim, right: ExtractedClaim
) -> bool:
    predicates = {
        normalize_predicate(left.predicate),
        normalize_predicate(right.predicate),
    }
    return predicates in (
        {"continuous_presence", "departure_from"},
        {"continuous_presence", "left_location"},
    )


def statement_scope_is_general(claim: ExtractedClaim) -> bool:
    scope = normalize_text(claim.scope)
    return any(
        marker in scope
        for marker in ("general habit", "routine", "usual", "typically", "normally")
    )
