from __future__ import annotations

from datetime import datetime, timezone
from typing import Protocol
from uuid import uuid4

from app.engine.classifier import classify_transcripts
from app.schemas.models import (
    AnalysisCounts,
    AnalysisRequest,
    AnalysisResult,
)
from app.services.anthropic_extractor import AnthropicExtractor
from app.services.exceptions import InvalidExtractionError

ENGINE_VERSION = "1.0"


class ClaimExtractor(Protocol):
    def extract(
        self,
        transcript_id: str,
        transcript_label: str,
        transcript_text: str,
        witness_name: str,
    ): ...


def analyze(request: AnalysisRequest, extractor: ClaimExtractor | None = None) -> AnalysisResult:
    selected_extractor = extractor or AnthropicExtractor()
    transcript_a_id = str(uuid4())
    transcript_b_id = str(uuid4())
    claims_a = selected_extractor.extract(
        transcript_a_id,
        request.transcript_a.label,
        request.transcript_a.content,
        request.witness_name,
    )
    claims_b = selected_extractor.extract(
        transcript_b_id,
        request.transcript_b.label,
        request.transcript_b.content,
        request.witness_name,
    )
    if claims_a is None or claims_b is None:
        raise InvalidExtractionError(
            "The analysis service returned an invalid extraction response."
        )

    findings, counts, warnings = classify_transcripts(
        transcript_a_id,
        request.transcript_a.label,
        request.transcript_a.content,
        claims_a,
        transcript_b_id,
        request.transcript_b.label,
        request.transcript_b.content,
        claims_b,
    )
    limitations = [
        "Automated comparisons assist review and do not determine credibility or legal significance."
    ]
    if warnings:
        limitations.append(
            f"{len(warnings)} claim(s) were excluded because their quotation or source could not be verified."
        )

    return AnalysisResult(
        analysis_id=str(uuid4()),
        created_at=datetime.now(timezone.utc),
        engine_version=ENGINE_VERSION,
        witness_name=request.witness_name,
        transcript_a_label=request.transcript_a.label,
        transcript_b_label=request.transcript_b.label,
        counts=counts if counts else AnalysisCounts(),
        findings=findings,
        limitations=limitations,
    )
