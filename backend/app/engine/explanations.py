from __future__ import annotations

from app.schemas.models import FindingCategory, VerifiedClaim


def create_finding_text(
    left: VerifiedClaim,
    right: VerifiedClaim,
    category: FindingCategory,
    rationale: str,
) -> tuple[str, str]:
    predicate = left.claim.predicate.replace("_", " ")
    subject = left.claim.subject
    summary = (
        f"Potentially conflicting testimony about {predicate}"
        if subject.casefold() in {"witness", "i", "the witness"}
        else f"Potentially conflicting testimony about {subject}: {predicate}"
    )
    if category == FindingCategory.INFERENTIAL:
        summary = f"Possible factual tension: {summary[ len('Potentially conflicting testimony about '): ]}"

    explanation = (
        f"Transcript A states: “{left.claim.exact_quote}” "
        f"({left.transcript_label}, line {left.location.start_line}). "
        f"Transcript B states: “{right.claim.exact_quote}” "
        f"({right.transcript_label}, line {right.location.start_line}). "
        f"{rationale} This comparison is an investigative lead for human review, "
        "not a finding that either statement is false."
    )
    return summary, explanation
