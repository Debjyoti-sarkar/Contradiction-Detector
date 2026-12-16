from __future__ import annotations

from dataclasses import dataclass
from itertools import product
from uuid import uuid4

from app.config import settings
from app.engine.confidence import ConfidenceInput, calculate_confidence
from app.engine.explanations import create_finding_text
from app.engine.matching import (
    is_continuous_presence_vs_departure,
    is_location_predicate,
    is_single_value_predicate,
    location_scope_conflict,
    same_event,
    same_object,
    same_predicate,
    same_relevant_people,
    same_subject,
    statement_scope_is_general,
)
from app.engine.normalization import (
    claim_signature,
    is_witness_statement,
    normalize_object,
    normalize_predicate,
)
from app.engine.temporal import TemporalAlignment, compare_time
from app.schemas.models import (
    AnalysisCounts,
    EvidenceQuote,
    ExtractedClaim,
    Finding,
    FindingCategory,
    Polarity,
    ReviewPriority,
    VerifiedClaim,
)


@dataclass(frozen=True)
class PairDecision:
    category: FindingCategory | None
    reason: str
    proposition_match: float = 0.0
    incompatibility_strength: float = 0.0
    limitations: tuple[str, ...] = ()


def classify_pair(left: VerifiedClaim, right: VerifiedClaim) -> Finding | None:
    a, b = left.claim, right.claim
    if not is_witness_statement(a) or not is_witness_statement(b):
        return None
    if not same_subject(a, b) or not same_relevant_people(a, b):
        return None
    if location_scope_conflict(a, b):
        return None
    if a.modality.value == "HYPOTHETICAL" or b.modality.value == "HYPOTHETICAL":
        return None

    event_labels_differ = not same_event(a, b)
    temporal = compare_time(a, b)
    if not temporal.compatible:
        if (
            same_predicate(a, b)
            and normalize_predicate(a.predicate)
            in {"arrival_time", "bedtime", "sleep_time", "duration"}
            and a.temporal_precision.value in {"APPROXIMATE", "BROAD"}
            and b.temporal_precision.value in {"APPROXIMATE", "BROAD"}
        ):
            temporal = TemporalAlignment(
                True,
                0.35,
                "The approximate time estimates differ, but wording and precision require human review.",
            )
        else:
            return None
    if event_labels_differ and not _event_mismatch_has_support(a, b, temporal):
        return None
    decision = _classify_propositions(a, b, temporal)
    if decision.category is None:
        return None

    limitations = list(decision.limitations)
    if event_labels_differ:
        limitations.append(
            "The extracted event labels differ; pairing relies on shared temporal details and requires human review."
        )
    if a.modality.value in {"POSSIBLE", "UNCERTAIN"} or b.modality.value in {
        "POSSIBLE",
        "UNCERTAIN",
    }:
        limitations.append("At least one statement is expressly uncertain or possible.")
    if temporal.score < 0.6:
        limitations.append("The temporal relationship between the statements is uncertain.")

    confidence = calculate_confidence(
        left,
        right,
        ConfidenceInput(
            category=decision.category,
            temporal_alignment=temporal.score,
            proposition_match=decision.proposition_match,
            incompatibility_strength=decision.incompatibility_strength,
            limitations=tuple(dict.fromkeys(limitations)),
        ),
    )
    rationale = f"{decision.reason} {temporal.explanation}"
    summary, explanation = create_finding_text(
        left, right, decision.category, rationale
    )
    return Finding(
        finding_id=str(uuid4()),
        category=decision.category,
        priority=confidence.priority,
        summary=summary,
        explanation=explanation,
        classification_rationale=rationale,
        quote_a=_quote(left),
        quote_b=_quote(right),
        confidence=confidence,
        limitations=list(dict.fromkeys(limitations)),
    )


def _event_mismatch_has_support(
    left: ExtractedClaim,
    right: ExtractedClaim,
    temporal: TemporalAlignment,
) -> bool:
    if temporal.score < 0.6:
        return False
    if (
        is_continuous_presence_vs_departure(left, right)
        and same_object(left, right)
    ):
        return True
    if (
        same_predicate(left, right)
        and same_object(left, right)
        and left.polarity != right.polarity
    ):
        return True
    if (
        same_predicate(left, right)
        and normalize_predicate(left.predicate)
        in {"arrival_time", "bedtime", "sleep_time", "duration"}
        and left.event_date is not None
        and left.event_date == right.event_date
    ):
        return True
    return (
        is_location_predicate(left)
        and is_location_predicate(right)
        and temporal.precise_overlap
    )


def _classify_propositions(
    left: ExtractedClaim,
    right: ExtractedClaim,
    temporal: TemporalAlignment,
) -> PairDecision:
    left_predicate = normalize_predicate(left.predicate)
    right_predicate = normalize_predicate(right.predicate)
    left_object = normalize_object(left.object)
    right_object = normalize_object(right.object)
    if statement_scope_is_general(left) != statement_scope_is_general(right):
        if left_predicate in {"bedtime", "sleep_time", "arrival_time", "duration"}:
            return PairDecision(
                FindingCategory.INFERENTIAL,
                "A general pattern differs from a specific recollection; an exception may explain the difference.",
                proposition_match=0.7,
                incompatibility_strength=0.35,
                limitations=("A routine statement does not necessarily describe this specific occasion.",),
            )
        return PairDecision(None, "A general pattern and a specific exception can both be true.")

    if is_continuous_presence_vs_departure(left, right) and same_object(left, right):
        uncertainty = left.modality.value in {"POSSIBLE", "UNCERTAIN"} or right.modality.value in {
            "POSSIBLE",
            "UNCERTAIN",
        }
        return PairDecision(
            FindingCategory.DIRECT,
            "A claim of continuous presence conflicts with a claim of departure from the same location.",
            proposition_match=0.9,
            incompatibility_strength=0.8 if uncertainty else 1.0,
            limitations=("One statement may describe only a brief or qualified event.",)
            if uncertainty
            else (),
        )

    if left_predicate != right_predicate:
        return PairDecision(None, "The predicates do not describe the same fact.")

    opposite_polarity = left.polarity != right.polarity
    if opposite_polarity:
        if not same_object(left, right):
            return PairDecision(None, "The claims do not establish the same object or proposition.")
        if (
            left.modality.value in {"POSSIBLE", "UNCERTAIN", "HYPOTHETICAL"}
            or right.modality.value in {"POSSIBLE", "UNCERTAIN", "HYPOTHETICAL"}
        ):
            return PairDecision(
                FindingCategory.INFERENTIAL,
                "The claims point in opposite directions, but at least one is qualified or uncertain.",
                proposition_match=0.9,
                incompatibility_strength=0.55,
                limitations=("Qualified language prevents a conclusive direct classification.",),
            )
        return PairDecision(
            FindingCategory.DIRECT,
            "The statements assert and deny the same proposition.",
            proposition_match=1.0,
            incompatibility_strength=1.0,
        )

    if left_object != right_object and is_single_value_predicate(left):
        if is_location_predicate(left) and temporal.precise_overlap:
            return PairDecision(
                FindingCategory.DIRECT,
                "The claims identify different locations for a single overlapping period.",
                proposition_match=0.85,
                incompatibility_strength=0.9,
            )
        if is_location_predicate(left):
            return PairDecision(
                None,
                "Different locations are not shown to overlap in time.",
            )
        if (
            left_predicate in {"arrival_time", "bedtime", "sleep_time"}
            and temporal.overlapping_intervals
        ):
            return PairDecision(
                None,
                "The stated approximate time ranges overlap and can both be true.",
            )
        if temporal.score >= 0.6:
            return PairDecision(
                FindingCategory.INFERENTIAL,
                "The claims provide materially different values for a fact that is ordinarily singular, but the wording may allow explanation.",
                proposition_match=0.75,
                incompatibility_strength=0.55,
                limitations=("The differing values may reflect approximation or different context.",),
            )

    if not same_object(left, right):
        return PairDecision(None, "The claims do not establish the same object or proposition.")

    return PairDecision(None, "The statements are compatible or do not establish an incompatibility.")


def classify_transcripts(
    transcript_a_id: str,
    transcript_a_label: str,
    transcript_a_text: str,
    claims_a: list[ExtractedClaim],
    transcript_b_id: str,
    transcript_b_label: str,
    transcript_b_text: str,
    claims_b: list[ExtractedClaim],
) -> tuple[list[Finding], AnalysisCounts, list[str]]:
    verified_a, rejected_a = _verify_claims(
        claims_a, transcript_a_id, transcript_a_label, transcript_a_text
    )
    verified_b, rejected_b = _verify_claims(
        claims_b, transcript_b_id, transcript_b_label, transcript_b_text
    )

    findings: list[Finding] = []
    seen_signatures: set[tuple[str, ...]] = set()
    filtered_count = 0
    for left, right in product(verified_a, verified_b):
        finding = classify_pair(left, right)
        if finding is None:
            filtered_count += 1
            continue
        signature = tuple(
            sorted((left.claim.exact_quote, right.claim.exact_quote))
        ) + (finding.category.value,)
        if signature in seen_signatures:
            filtered_count += 1
            continue
        seen_signatures.add(signature)
        findings.append(finding)

    counts = AnalysisCounts(
        direct=sum(f.category == FindingCategory.DIRECT for f in findings),
        inferential=sum(f.category == FindingCategory.INFERENTIAL for f in findings),
        requiring_review=sum(f.review_status.value == "pending" for f in findings),
        filtered_non_contradictions=filtered_count,
    )
    warnings = [
        reason for reason in (*rejected_a, *rejected_b) if reason
    ]
    return findings, counts, warnings


def _verify_claims(
    claims: list[ExtractedClaim],
    transcript_id: str,
    transcript_label: str,
    transcript_text: str,
) -> tuple[list[VerifiedClaim], list[str]]:
    from app.engine.quote_verification import verify_quote

    accepted: list[VerifiedClaim] = []
    rejected: list[str] = []
    signatures: set[tuple[str, ...]] = set()
    for claim in claims:
        if claim.transcript_id and claim.transcript_id != transcript_id:
            rejected.append("An extracted claim identified the wrong transcript.")
            continue
        signature = claim_signature(claim)
        if signature in signatures:
            continue
        signatures.add(signature)
        verification = verify_quote(
            claim, transcript_id, transcript_label, transcript_text
        )
        if verification.result is None:
            rejected.append(verification.reason)
        elif is_witness_statement(verification.result.claim):
            accepted.append(verification.result)
        else:
            rejected.append("A non-witness statement was excluded from comparison.")
    return accepted, rejected


def _quote(claim: VerifiedClaim) -> EvidenceQuote:
    return EvidenceQuote(
        transcript_id=claim.claim.transcript_id,
        transcript_label=claim.transcript_label,
        exact_quote=claim.claim.exact_quote,
        start_offset=claim.location.start_offset,
        end_offset=claim.location.end_offset,
        start_line=claim.location.start_line,
        end_line=claim.location.end_line,
        line_numbers_generated=claim.location.line_numbers_generated,
    )
