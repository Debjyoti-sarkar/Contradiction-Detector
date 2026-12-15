from __future__ import annotations

from dataclasses import dataclass

from app.config import settings
from app.schemas.models import (
    ConfidenceBreakdown,
    ConfidenceComponents,
    FindingCategory,
    ReviewPriority,
    VerifiedClaim,
)

CONFIDENCE_FORMULA = (
    "0.35 × proposition match + 0.30 × incompatibility strength + "
    "0.20 × temporal alignment + 0.15 × evidence specificity"
)


@dataclass(frozen=True)
class ConfidenceInput:
    category: FindingCategory
    temporal_alignment: float
    proposition_match: float
    incompatibility_strength: float
    limitations: tuple[str, ...] = ()


def calculate_confidence(
    left: VerifiedClaim,
    right: VerifiedClaim,
    values: ConfidenceInput,
) -> ConfidenceBreakdown:
    quote_sizes = min(
        len(left.claim.exact_quote.strip()),
        len(right.claim.exact_quote.strip()),
    )
    evidence_specificity = min(1.0, quote_sizes / 120)
    if left.claim.source_context or right.claim.source_context:
        evidence_specificity = min(1.0, evidence_specificity + 0.1)
    if values.limitations:
        evidence_specificity *= 0.75

    components = ConfidenceComponents(
        proposition_match=_bounded(values.proposition_match),
        incompatibility_strength=_bounded(values.incompatibility_strength),
        temporal_alignment=_bounded(values.temporal_alignment),
        evidence_specificity=_bounded(evidence_specificity),
    )
    raw_score = (
        0.35 * components.proposition_match
        + 0.30 * components.incompatibility_strength
        + 0.20 * components.temporal_alignment
        + 0.15 * components.evidence_specificity
    )
    if values.limitations:
        raw_score *= 0.8
    score = round(_bounded(raw_score) * 100)
    normalized = score / 100
    priority = _priority(normalized)
    explanation = (
        "This is a deterministic review-priority score, not a probability that a "
        "witness is lying. It combines proposition alignment, incompatibility, "
        "temporal alignment, and source specificity. "
    )
    if values.limitations:
        explanation += "The score is reduced because essential wording or timing remains uncertain."
    else:
        explanation += "Both quotations were verified in the supplied transcripts."
    return ConfidenceBreakdown(
        score=score,
        priority=priority,
        components=components,
        formula=CONFIDENCE_FORMULA,
        explanation=explanation,
        rules_applied=[
            f"Proposition match weighted at 0.35: {components.proposition_match:.2f}",
            f"Incompatibility weighted at 0.30: {components.incompatibility_strength:.2f}",
            f"Temporal alignment weighted at 0.20: {components.temporal_alignment:.2f}",
            f"Evidence specificity weighted at 0.15: {components.evidence_specificity:.2f}",
            *(
                ["Uncertainty limitation multiplier applied (0.80)."]
                if values.limitations
                else []
            ),
        ],
    )


def _bounded(value: float) -> float:
    return max(0.0, min(1.0, value))


def _priority(score: float) -> ReviewPriority:
    if score >= settings.high_priority_threshold:
        return ReviewPriority.HIGH
    if score >= settings.medium_priority_threshold:
        return ReviewPriority.MEDIUM
    return ReviewPriority.LOW
