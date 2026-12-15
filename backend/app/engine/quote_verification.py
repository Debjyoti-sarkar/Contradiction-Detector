from __future__ import annotations

from dataclasses import dataclass

from app.schemas.models import ExtractedClaim, EvidenceLocation, VerifiedClaim

MIN_VERIFIABLE_QUOTE_CHARS = 12


@dataclass(frozen=True)
class QuoteVerification:
    verified: bool
    result: VerifiedClaim | None
    reason: str


def verify_quote(
    claim: ExtractedClaim,
    transcript_id: str,
    transcript_label: str,
    original_text: str,
) -> QuoteVerification:
    quote = claim.exact_quote
    if len(quote.strip()) < MIN_VERIFIABLE_QUOTE_CHARS:
        return QuoteVerification(False, None, "Quotation is too short to establish context.")

    offsets: list[int] = []
    search_from = 0
    while True:
        start = original_text.find(quote, search_from)
        if start < 0:
            break
        offsets.append(start)
        search_from = start + 1

    if not offsets:
        return QuoteVerification(False, None, "Quotation does not exactly match the source transcript.")

    if len(offsets) > 1:
        context = claim.source_context
        if not context:
            return QuoteVerification(
                False,
                None,
                "Quotation occurs multiple times and has no verified surrounding context.",
            )
        context_start = original_text.find(context)
        if context_start < 0:
            return QuoteVerification(
                False, None, "Surrounding source context does not match the transcript."
            )
        relative_quote_start = context.find(quote)
        if relative_quote_start < 0:
            return QuoteVerification(
                False, None, "Quotation is not contained in its stated source context."
            )
        start = context_start + relative_quote_start
        if start not in offsets:
            return QuoteVerification(False, None, "Source offsets could not be verified.")
    else:
        start = offsets[0]

    end = start + len(quote)
    start_line = original_text.count("\n", 0, start) + 1
    end_line = original_text.count("\n", 0, end) + 1
    verified_claim = claim.model_copy(update={"transcript_id": transcript_id})
    return QuoteVerification(
        True,
        VerifiedClaim(
            claim=verified_claim,
            transcript_label=transcript_label,
            location=EvidenceLocation(
                start_offset=start,
                end_offset=end,
                start_line=start_line,
                end_line=end_line,
                line_numbers_generated=True,
            ),
        ),
        "Quotation exactly matches the source transcript.",
    )
