from __future__ import annotations

from datetime import date, datetime

import pytest

from app.engine.classifier import classify_transcripts
from app.engine.confidence import ConfidenceInput, calculate_confidence
from app.engine.quote_verification import verify_quote
from app.schemas.models import (
    FindingCategory,
    Modality,
    Polarity,
    SpeakerRole,
    TemporalPrecision,
)
from conftest import make_claim


EVENING = "The witness gave testimony about the same evening and event."


def _case_param(*values, id: str, **options):
    return pytest.param(*values, options, id=id)


def _case(
    quote_a: str,
    predicate_a: str,
    object_a: str | None,
    quote_b: str,
    predicate_b: str,
    object_b: str | None,
    outcome: str | None,
    *,
    polarity_a: Polarity = Polarity.POSITIVE,
    polarity_b: Polarity = Polarity.POSITIVE,
    subject_a: str = "witness",
    subject_b: str = "witness",
    event_a: str | None = "same incident",
    event_b: str | None = "same incident",
    date_a: date | None = date(2023, 3, 14),
    date_b: date | None = date(2023, 3, 14),
    period_a: str | None = "evening",
    period_b: str | None = "evening",
    start_a: datetime | None = None,
    end_a: datetime | None = None,
    start_b: datetime | None = None,
    end_b: datetime | None = None,
    precision_a: TemporalPrecision = TemporalPrecision.EXACT,
    precision_b: TemporalPrecision = TemporalPrecision.EXACT,
    modality_a: Modality = Modality.DEFINITE,
    modality_b: Modality = Modality.DEFINITE,
    scope_a: str | None = None,
    scope_b: str | None = None,
    location_scope_a: str | None = None,
    location_scope_b: str | None = None,
    people_a: list[str] | None = None,
    people_b: list[str] | None = None,
    speaker_a: SpeakerRole = SpeakerRole.WITNESS,
    speaker_b: SpeakerRole = SpeakerRole.WITNESS,
):
    claim_a = make_claim(
        quote_a,
        predicate=predicate_a,
        object=object_a,
        polarity=polarity_a,
        subject=subject_a,
        event=event_a,
        event_date=date_a,
        time_period=period_a,
        start_time=start_a,
        end_time=end_a,
        temporal_precision=precision_a,
        modality=modality_a,
        scope=scope_a,
        location_scope=location_scope_a,
        people_involved=people_a,
        speaker_role=speaker_a,
    )
    claim_b = make_claim(
        quote_b,
        predicate=predicate_b,
        object=object_b,
        polarity=polarity_b,
        subject=subject_b,
        event=event_b,
        event_date=date_b,
        time_period=period_b,
        start_time=start_b,
        end_time=end_b,
        temporal_precision=precision_b,
        modality=modality_b,
        scope=scope_b,
        location_scope=location_scope_b,
        people_involved=people_b,
        speaker_role=speaker_b,
    )
    findings, _, _ = classify_transcripts(
        "transcript-a",
        "Deposition A",
        f"Q. {quote_a}\n{EVENING}",
        [claim_a],
        "transcript-b",
        "Deposition B",
        f"Q. {quote_b}\n{EVENING}",
        [claim_b],
    )
    category = findings[0].category.value if findings else None
    return findings, category, outcome


CASES = [
    _case_param(
        '"I was at home all evening."',
        "continuous_presence",
        "home",
        '"I left home that evening to buy groceries."',
        "departure_from",
        "home",
        "direct",
        modality_b=Modality.POSSIBLE,
        id="TC-001-explicit-location-conflict",
    ),
    _case_param(
        '"I was physically present at the warehouse on Monday."',
        "presence_at",
        "warehouse",
        '"I was not at the warehouse on Monday."',
        "presence_at",
        "warehouse",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-002-explicit-presence",
    ),
    _case_param(
        '"I owned a grey Honda Civic in March."',
        "ownership",
        "vehicle",
        '"I did not own a vehicle in March."',
        "ownership",
        "vehicle",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-003-ownership",
    ),
    _case_param(
        '"I had never heard of Daniel Cho before the incident."',
        "awareness",
        "Daniel Cho",
        '"I knew of Daniel Cho before the incident."',
        "awareness",
        "Daniel Cho",
        "direct",
        polarity_a=Polarity.NEGATIVE,
        id="TC-004-prior-awareness",
    ),
    _case_param(
        '"I met Daniel Cho in person before the incident."',
        "meeting",
        "Daniel Cho in person",
        '"I had never met Daniel Cho in person before the incident."',
        "meeting",
        "Daniel Cho in person",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-005-explicit-meeting",
    ),
    _case_param(
        '"I attended the meeting on 12 March."',
        "attendance",
        "meeting",
        '"I did not attend the meeting on 12 March."',
        "attendance",
        "meeting",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-006-attendance",
    ),
    _case_param(
        '"I paid the invoice in full."',
        "payment",
        "invoice",
        '"I never paid that invoice."',
        "payment",
        "invoice",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-007-payment",
    ),
    _case_param(
        '"I had my phone with me that evening."',
        "possession",
        "phone",
        '"I left my phone at home that evening."',
        "possession",
        "phone",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-008-phone-possession",
    ),
    _case_param(
        '"I usually went to sleep around 10 PM."',
        "bedtime",
        "10 PM",
        '"I remember being awake until approximately midnight that night."',
        "bedtime",
        "midnight",
        "inferential",
        precision_a=TemporalPrecision.BROAD,
        precision_b=TemporalPrecision.APPROXIMATE,
        scope_a="general habit",
        id="TC-009-routine-bedtime",
    ),
    _case_param(
        '"I arrived around 7 PM."',
        "arrival_time",
        "7 PM",
        '"I think I arrived closer to 8 PM."',
        "arrival_time",
        "8 PM",
        "inferential",
        precision_a=TemporalPrecision.APPROXIMATE,
        precision_b=TemporalPrecision.APPROXIMATE,
        period_a=None,
        period_b=None,
        id="TC-010-approximate-arrival",
    ),
    _case_param(
        '"I definitely did not leave the building."',
        "departure_from",
        "building",
        '"I might have stepped outside briefly."',
        "departure_from",
        "building",
        "inferential",
        polarity_a=Polarity.NEGATIVE,
        modality_b=Modality.POSSIBLE,
        id="TC-011-uncertain-memory",
    ),
    _case_param(
        '"I never normally worked on Sundays."',
        "work_sunday",
        "work",
        '"I worked on one Sunday in June."',
        "work_sunday",
        "work",
        None,
        scope_a="general habit",
        scope_b="specific occasion",
        id="TC-012-routine-and-exception",
    ),
    _case_param(
        '"I spoke with the manager before leaving."',
        "conversation_before_departure",
        "manager",
        '"I left before speaking with the manager."',
        "conversation_before_departure",
        "manager",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-013-event-sequence",
    ),
    _case_param(
        '"The meeting lasted approximately 30 minutes."',
        "duration",
        "30 minutes",
        '"The meeting lasted close to an hour."',
        "duration",
        "60 minutes",
        "inferential",
        precision_a=TemporalPrecision.APPROXIMATE,
        precision_b=TemporalPrecision.APPROXIMATE,
        id="TC-014-duration-estimates",
    ),
    _case_param(
        '"I was alone at home."',
        "alone",
        "at home",
        '"My neighbor saw me in the parking lot."',
        "witnessed_by",
        "neighbor",
        None,
        id="TC-015-alone-versus-seen",
    ),
    _case_param(
        '"I have never entered the Hargrove Street warehouse."',
        "presence_at",
        "warehouse",
        '"I drove through the Hargrove Street area."',
        "presence_at",
        "area",
        None,
        polarity_a=Polarity.NEGATIVE,
        location_scope_a="building",
        location_scope_b="area",
        id="TC-016-building-versus-area",
    ),
    _case_param(
        '"I owned a grey Honda Civic."',
        "ownership",
        "vehicle",
        '"The witness discussed the weather during the interview."',
        "weather",
        "clear",
        None,
        id="TC-017-omitted-vehicle",
    ),
    _case_param(
        '"My wife was travelling in Portland."',
        "location",
        "Portland",
        '"The witness described the office layout."',
        "office_layout",
        "office",
        None,
        id="TC-018-omitted-spouse",
    ),
    _case_param(
        '"I ordered pizza around 7 PM."',
        "purchase",
        "pizza",
        '"I may have gone to buy groceries around 7:30 PM."',
        "purchase",
        "groceries",
        None,
        id="TC-019-pizza-and-groceries",
    ),
    _case_param(
        '"I was at home on 14 March."',
        "presence_at",
        "home",
        '"I was at work on 15 March."',
        "presence_at",
        "work",
        None,
        date_b=date(2023, 3, 15),
        id="TC-020-different-dates",
    ),
    _case_param(
        '"John owned the vehicle."',
        "ownership",
        "vehicle",
        '"Michael did not own the vehicle."',
        "ownership",
        "vehicle",
        None,
        polarity_b=Polarity.NEGATIVE,
        subject_a="John",
        subject_b="Michael",
        id="TC-021-different-people",
    ),
    _case_param(
        '"I owned a Honda Civic."',
        "ownership",
        "Honda Civic",
        '"I did not own a Toyota Corolla."',
        "ownership",
        "Toyota Corolla",
        None,
        polarity_b=Polarity.NEGATIVE,
        id="TC-022-different-vehicles",
    ),
    _case_param(
        '"I was at the Bengaluru office."',
        "presence_at",
        "Bengaluru office",
        '"I was at the Mumbai office."',
        "presence_at",
        "Mumbai office",
        None,
        period_a=None,
        period_b=None,
        precision_a=TemporalPrecision.BROAD,
        precision_b=TemporalPrecision.BROAD,
        id="TC-023-different-locations-no-overlap",
    ),
    _case_param(
        '"I usually stayed home on weekends."',
        "presence_at",
        "home",
        '"I went out last Saturday."',
        "presence_at",
        "outside",
        None,
        scope_a="general habit",
        scope_b="specific occasion",
        id="TC-024-general-pattern-exception",
    ),
    _case_param(
        '"I never met Daniel personally."',
        "meeting",
        "Daniel",
        '"I knew who Daniel was through mutual friends."',
        "awareness",
        "Daniel",
        None,
        polarity_a=Polarity.NEGATIVE,
        id="TC-025-meeting-versus-awareness",
    ),
    _case_param(
        '"I visited the Hargrove Street area."',
        "presence_at",
        "area",
        '"I never visited 22 Hargrove Street."',
        "presence_at",
        "22 Hargrove Street",
        None,
        polarity_b=Polarity.NEGATIVE,
        location_scope_a="area",
        location_scope_b="address",
        id="TC-026-area-versus-address",
    ),
    _case_param(
        '"I definitely attended the event."',
        "attendance",
        "event",
        '"I may have attended the event."',
        "attendance",
        "event",
        None,
        modality_b=Modality.POSSIBLE,
        id="TC-027-possible-versus-definite",
    ),
    _case_param(
        '"I received the payment."',
        "receipt",
        "payment",
        '"I did not receive the payment."',
        "receipt",
        "payment",
        "direct",
        polarity_b=Polarity.NEGATIVE,
        id="TC-028-negation",
    ),
    _case_param(
        '"I never said that I did not receive the payment."',
        "statement_about_receipt",
        "denial statement",
        '"I said that I received the payment."',
        "statement_about_receipt",
        "affirmative statement",
        None,
        id="TC-029-double-negation-not-assumed",
    ),
    _case_param(
        '"I was not at the office."',
        "presence_at",
        "office",
        '"If I had been at the office, I would have spoken to him."',
        "presence_at",
        "office",
        None,
        modality_b=Modality.HYPOTHETICAL,
        id="TC-030-hypothetical",
    ),
    _case_param(
        '"So you were at the warehouse?"',
        "presence_at",
        "warehouse",
        '"I was not at the warehouse that day."',
        "presence_at",
        "warehouse",
        None,
        speaker_a=SpeakerRole.ATTORNEY,
        polarity_a=Polarity.POSITIVE,
        polarity_b=Polarity.NEGATIVE,
        id="TC-031-attorney-question",
    ),
    _case_param(
        '"I was at home all evening."',
        "continuous_presence",
        "home",
        '"I left briefly, but I returned."',
        "departure_from",
        "home",
        "direct",
        id="TC-032-compound-answer",
    ),
    _case_param(
        '"I was at the office from 2 PM to 5 PM."',
        "presence_at",
        "office",
        '"I was at home from 3 PM to 4 PM."',
        "presence_at",
        "home",
        "direct",
        start_a=datetime.fromisoformat("2023-03-14T14:00:00"),
        end_a=datetime.fromisoformat("2023-03-14T17:00:00"),
        start_b=datetime.fromisoformat("2023-03-14T15:00:00"),
        end_b=datetime.fromisoformat("2023-03-14T16:00:00"),
        id="TC-033-overlapping-location-times",
    ),
    _case_param(
        '"I was at the office from 2 PM to 3 PM."',
        "presence_at",
        "office",
        '"I was at home from 4 PM to 5 PM."',
        "presence_at",
        "home",
        None,
        start_a=datetime.fromisoformat("2023-03-14T14:00:00"),
        end_a=datetime.fromisoformat("2023-03-14T15:00:00"),
        start_b=datetime.fromisoformat("2023-03-14T16:00:00"),
        end_b=datetime.fromisoformat("2023-03-14T17:00:00"),
        id="TC-034-non-overlapping-times",
    ),
    _case_param(
        '"I arrived between 6 PM and 7 PM."',
        "arrival_time",
        "6 to 7 PM",
        '"I arrived around 6:30 PM."',
        "arrival_time",
        "6:30 PM",
        None,
        start_a=datetime.fromisoformat("2023-03-14T18:00:00"),
        end_a=datetime.fromisoformat("2023-03-14T19:00:00"),
        start_b=datetime.fromisoformat("2023-03-14T18:30:00"),
        end_b=datetime.fromisoformat("2023-03-14T18:40:00"),
        precision_a=TemporalPrecision.APPROXIMATE,
        precision_b=TemporalPrecision.APPROXIMATE,
        id="TC-035-overlapping-approximate-ranges",
    ),
    _case_param(
        '"I made the call at 9 AM IST."',
        "call_time",
        "same call",
        '"I made the call at 3:30 AM UTC."',
        "call_time",
        "same call",
        None,
        start_a=datetime.fromisoformat("2023-03-14T09:00:00+05:30"),
        end_a=datetime.fromisoformat("2023-03-14T09:00:00+05:30"),
        start_b=datetime.fromisoformat("2023-03-14T03:30:00+00:00"),
        end_b=datetime.fromisoformat("2023-03-14T03:30:00+00:00"),
        id="TC-036-timezone-equivalence",
    ),
    _case_param(
        '"I met him the following day."',
        "meeting",
        "him",
        '"I met him two days later."',
        "meeting",
        "him",
        None,
        event_a="following day",
        event_b="two days later",
        date_a=None,
        date_b=None,
        period_a=None,
        period_b=None,
        id="TC-037-relative-date-ambiguity",
    ),
    _case_param(
        '"I usually left at 5 PM."',
        "departure_time",
        "5 PM",
        '"On that particular day, I left at 7 PM."',
        "departure_time",
        "7 PM",
        None,
        scope_a="general habit",
        scope_b="specific date",
        id="TC-038-routine-versus-specific-date",
    ),
]


@pytest.mark.parametrize(
    (
        "quote_a",
        "predicate_a",
        "object_a",
        "quote_b",
        "predicate_b",
        "object_b",
        "expected",
        "options",
    ),
    CASES,
)
def test_acceptance_cases_001_to_038(
    quote_a: str,
    predicate_a: str,
    object_a: str | None,
    quote_b: str,
    predicate_b: str,
    object_b: str | None,
    expected: str | None,
    options: dict,
) -> None:
    findings, actual, _ = _case(
        quote_a,
        predicate_a,
        object_a,
        quote_b,
        predicate_b,
        object_b,
        expected,
        **options,
    )
    assert actual == expected
    if expected:
        finding = findings[0]
        assert finding.quote_a.exact_quote == quote_a
        assert finding.quote_b.exact_quote == quote_b
        assert finding.review_status.value == "pending"
        assert finding.confidence.score >= 0
        assert finding.confidence.explanation
    else:
        assert findings == []


def test_different_event_labels_can_match_with_shared_date_and_period() -> None:
    findings, actual, _ = _case(
        '"I was at home all evening."',
        "continuous_presence",
        "home",
        '"I left home briefly to buy groceries."',
        "departure_from",
        "home",
        "direct",
        event_a="home evening",
        event_b="grocery outing",
    )

    assert actual == "direct"
    assert any("event labels differ" in item for item in findings[0].limitations)


def test_different_events_do_not_pair_compatible_purchases() -> None:
    findings, actual, _ = _case(
        '"I ordered pizza around 7 PM."',
        "purchase",
        "pizza",
        '"I may have bought groceries around 7:30 PM."',
        "purchase",
        "groceries",
        None,
        event_a="dinner",
        event_b="grocery shopping",
    )

    assert actual is None
    assert findings == []


def test_different_event_labels_can_align_sleep_times_for_same_date() -> None:
    findings, actual, _ = _case(
        '"I went to sleep around 10 PM."',
        "bedtime",
        "10 PM",
        '"I went to sleep around midnight."',
        "bedtime",
        "midnight",
        "inferential",
        event_a="usual sleep schedule",
        event_b="incident sleep",
        scope_a="general habit",
        scope_b="specific date",
        precision_a=TemporalPrecision.BROAD,
        precision_b=TemporalPrecision.APPROXIMATE,
    )

    assert actual == "inferential"
    assert any("event labels differ" in item for item in findings[0].limitations)


def test_fabricated_quote_is_excluded_from_evidence() -> None:
    fake = make_claim(
        '"I secretly left the building at midnight."',
        predicate="departure_from",
        object="building",
    )
    result = verify_quote(fake, "a", "Deposition A", "I was home all evening.")
    assert result.verified is False
    assert result.result is None


def test_exact_partial_quote_is_accepted_and_line_references_are_generated() -> None:
    text = "Q. Please describe the event.\nA. I paid the invoice in full on Friday."
    quote = "I paid the invoice in full on Friday."
    claim = make_claim(quote, predicate="payment", object="invoice")
    result = verify_quote(claim, "a", "Deposition A", text)
    assert result.verified is True
    assert result.result is not None
    assert result.result.location.start_line == 2
    assert result.result.location.line_numbers_generated is True


def test_ambiguous_duplicate_quote_requires_verifiable_context() -> None:
    quote = '"I was at home all evening."'
    claim = make_claim(quote, predicate="presence_at", object="home")
    result = verify_quote(claim, "a", "Deposition A", f"{quote}\nLater: {quote}")
    assert result.verified is False
    assert "multiple times" in result.reason


def test_context_disambiguates_repeated_exact_quote() -> None:
    quote = '"I was at home all evening."'
    context = f"Q. Where were you? {quote}"
    claim = make_claim(
        quote,
        predicate="presence_at",
        object="home",
        source_context=context,
    )
    result = verify_quote(
        claim,
        "a",
        "Deposition A",
        f"{context}\nLater: {quote}",
    )
    assert result.verified is True
    assert result.result is not None
    assert result.result.location.start_offset == len("Q. Where were you? ")


def test_confidence_is_reproducible_and_model_independent() -> None:
    quote_a = '"I was present at the warehouse on Monday."'
    quote_b = '"I was not present at the warehouse on Monday."'
    source_a = f"{quote_a}\n"
    source_b = f"{quote_b}\n"
    verified_a = verify_quote(
        make_claim(quote_a, predicate="presence_at", object="warehouse"),
        "a",
        "A",
        source_a,
    ).result
    verified_b = verify_quote(
        make_claim(
            quote_b,
            predicate="presence_at",
            object="warehouse",
            polarity=Polarity.NEGATIVE,
        ),
        "b",
        "B",
        source_b,
    ).result
    assert verified_a is not None and verified_b is not None
    values = ConfidenceInput(
        category=FindingCategory.DIRECT,
        temporal_alignment=0.95,
        proposition_match=1.0,
        incompatibility_strength=1.0,
    )
    first = calculate_confidence(verified_a, verified_b, values)
    second = calculate_confidence(verified_a, verified_b, values)
    assert first == second
    assert first.priority.value == "high"
    assert "0.35" in first.formula
    assert "0.30" in first.formula
    assert "0.20" in first.formula
    assert "0.15" in first.formula


def test_unverified_claim_cannot_receive_an_ordinary_finding_score() -> None:
    fake = make_claim(
        '"I paid the invoice yesterday."',
        predicate="payment",
        object="invoice",
        polarity=Polarity.POSITIVE,
    )
    real = make_claim(
        '"I did not pay the invoice yesterday."',
        predicate="payment",
        object="invoice",
        polarity=Polarity.NEGATIVE,
    )
    findings, _, warnings = classify_transcripts(
        "a", "A", "A transcript without this claim.", [fake],
        "b", "B", real.exact_quote, [real],
    )
    assert findings == []
    assert warnings


def test_duplicate_extractions_do_not_duplicate_findings() -> None:
    quote_a = '"I received the payment in full."'
    quote_b = '"I did not receive the payment in full."'
    claim_a = make_claim(quote_a, predicate="receipt", object="payment")
    claim_b = make_claim(
        quote_b,
        predicate="receipt",
        object="payment",
        polarity=Polarity.NEGATIVE,
    )
    findings, _, _ = classify_transcripts(
        "a", "A", quote_a, [claim_a, claim_a.model_copy()],
        "b", "B", quote_b, [claim_b, claim_b.model_copy()],
    )
    assert len(findings) == 1


def test_extraction_suggested_confidence_is_not_a_supported_claim_field() -> None:
    raw = {
        "exact_quote": '"I received the invoice payment."',
        "subject": "witness",
        "predicate": "receipt",
        "object": "payment",
        "speaker_role": "WITNESS",
        "suggested_confidence": 0.01,
    }
    claim = make_claim(
        raw["exact_quote"],
        predicate=raw["predicate"],
        object=raw["object"],
    ).model_validate(raw)
    assert not hasattr(claim, "suggested_confidence")


def test_marcus_webb_regression_preserves_context_and_omissions() -> None:
    transcript_a = "\n".join(
        [
            '"I was at home all evening and never left."',
            '"I usually went to sleep around 10 PM."',
            '"I was inside the warehouse building at about 8 PM."',
            '"I had never heard of Daniel Cho before the incident."',
            '"I bought groceries after work."',
            '"I spoke with the manager before leaving."',
        ]
    )
    transcript_b = "\n".join(
        [
            '"I left home briefly to buy groceries."',
            '"I was awake until approximately midnight that night."',
            '"I was in the surrounding warehouse area at about 8 PM."',
            '"I knew of Daniel Cho before the incident."',
            '"I ordered a pizza at 7 PM."',
        ]
    )
    claims_a = [
        make_claim(
            '"I was at home all evening and never left."',
            predicate="continuous_presence",
            object="home",
            subject="Marcus Webb",
            event="incident evening",
        ),
        make_claim(
            '"I usually went to sleep around 10 PM."',
            predicate="bedtime",
            object="10 PM",
            subject="Marcus Webb",
            event="sleep schedule",
            scope="general habit",
            temporal_precision=TemporalPrecision.BROAD,
        ),
        make_claim(
            '"I was inside the warehouse building at about 8 PM."',
            predicate="presence_at",
            object="warehouse",
            subject="Marcus Webb",
            event="warehouse visit",
            location_scope="warehouse building",
        ),
        make_claim(
            '"I had never heard of Daniel Cho before the incident."',
            predicate="awareness",
            object="Daniel Cho",
            polarity=Polarity.NEGATIVE,
            subject="Marcus Webb",
            event="knowledge of Daniel Cho",
        ),
        make_claim(
            '"I bought groceries after work."',
            predicate="purchase",
            object="groceries",
            subject="Marcus Webb",
            event="grocery shopping",
        ),
        make_claim(
            '"I spoke with the manager before leaving."',
            predicate="conversation",
            object="manager",
            subject="Marcus Webb",
            event="manager conversation",
        ),
    ]
    claims_b = [
        make_claim(
            '"I left home briefly to buy groceries."',
            predicate="departure_from",
            object="home",
            subject="Marcus Webb",
            event="incident evening",
            modality=Modality.POSSIBLE,
        ),
        make_claim(
            '"I was awake until approximately midnight that night."',
            predicate="bedtime",
            object="midnight",
            subject="Marcus Webb",
            event="sleep schedule",
            scope="specific incident",
            temporal_precision=TemporalPrecision.APPROXIMATE,
        ),
        make_claim(
            '"I was in the surrounding warehouse area at about 8 PM."',
            predicate="presence_at",
            object="warehouse",
            subject="Marcus Webb",
            event="warehouse visit",
            location_scope="surrounding area",
        ),
        make_claim(
            '"I knew of Daniel Cho before the incident."',
            predicate="awareness",
            object="Daniel Cho",
            subject="Marcus Webb",
            event="knowledge of Daniel Cho",
        ),
        make_claim(
            '"I ordered a pizza at 7 PM."',
            predicate="purchase",
            object="pizza",
            subject="Marcus Webb",
            event="dinner",
        ),
    ]

    findings, counts, _ = classify_transcripts(
        "marcus-a",
        "Marcus Webb - Session A",
        transcript_a,
        claims_a,
        "marcus-b",
        "Marcus Webb - Session B",
        transcript_b,
        claims_b,
    )

    finding_quotes = {
        frozenset((finding.quote_a.exact_quote, finding.quote_b.exact_quote))
        for finding in findings
    }
    assert counts.direct == 2
    assert counts.inferential == 1
    assert finding_quotes == {
        frozenset(
            (
                '"I was at home all evening and never left."',
                '"I left home briefly to buy groceries."',
            )
        ),
        frozenset(
            (
                '"I usually went to sleep around 10 PM."',
                '"I was awake until approximately midnight that night."',
            )
        ),
        frozenset(
            (
                '"I had never heard of Daniel Cho before the incident."',
                '"I knew of Daniel Cho before the incident."',
            )
        ),
    }
