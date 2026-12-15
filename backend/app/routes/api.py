from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from app.config import settings
from app.schemas.models import (
    AnalysisRequest,
    AnalysisResult,
    ClientConfig,
    ReviewUpdateRequest,
    ReviewUpdateResponse,
    TranscriptValidationResult,
)
from app.services.analysis import analyze
from app.services.exceptions import (
    ExtractionUnavailableError,
    InvalidExtractionError,
)
from app.services.exports import export_csv, export_pdf

router = APIRouter(prefix="/api")


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": settings.version}


@router.get("/version")
def version() -> dict[str, str]:
    return {"version": settings.version}


@router.get("/config", response_model=ClientConfig)
def client_config() -> ClientConfig:
    return ClientConfig(
        version=settings.version,
        max_transcript_chars=settings.max_transcript_chars,
        analysis_available=bool(settings.anthropic_api_key),
    )


@router.post("/validate", response_model=TranscriptValidationResult)
def validate_transcripts(payload: AnalysisRequest) -> TranscriptValidationResult:
    _check_transcript_limits(payload)
    return TranscriptValidationResult(
        valid=True,
        transcript_a_characters=len(payload.transcript_a.content),
        transcript_b_characters=len(payload.transcript_b.content),
    )


@router.post("/analyze", response_model=AnalysisResult)
async def analyze_transcripts(
    payload: AnalysisRequest,
    request: Request,
) -> AnalysisResult:
    _check_transcript_limits(payload)
    try:
        result = await run_in_threadpool(
            analyze,
            payload,
            request.app.state.extractor,
        )
    except ExtractionUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except InvalidExtractionError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    request.app.state.review_store.add(result)
    return result


@router.get("/analyses/{analysis_id}", response_model=AnalysisResult)
def get_analysis(analysis_id: str, request: Request) -> AnalysisResult:
    result = request.app.state.review_store.get(analysis_id)
    if result is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis was not found or has expired from temporary review storage.",
        )
    return result


@router.patch(
    "/analyses/{analysis_id}/findings/{finding_id}/review",
    response_model=ReviewUpdateResponse,
)
def update_review(
    analysis_id: str,
    finding_id: str,
    payload: ReviewUpdateRequest,
    request: Request,
) -> ReviewUpdateResponse:
    finding = request.app.state.review_store.update_review(
        analysis_id,
        finding_id,
        payload.review_status,
        payload.reviewer_note,
    )
    if finding is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis or finding was not found or has expired.",
        )
    return ReviewUpdateResponse(
        analysis_id=analysis_id,
        finding_id=finding_id,
        review_status=finding.review_status,
        reviewer_note=finding.reviewer_note,
    )


@router.get("/analyses/{analysis_id}/export/{format_name}")
def export_analysis(
    analysis_id: str,
    format_name: Literal["pdf", "csv", "json"],
    request: Request,
) -> Response:
    result = request.app.state.review_store.get(analysis_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Analysis was not found or has expired.")
    if format_name == "json":
        content = result.model_dump_json(indent=2).encode("utf-8")
        media_type = "application/json"
    elif format_name == "csv":
        content = export_csv(result)
        media_type = "text/csv; charset=utf-8"
    else:
        content = export_pdf(result)
        media_type = "application/pdf"
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="verity-{format_name}-report.{"pdf" if format_name == "pdf" else format_name}"',
            "Cache-Control": "no-store",
        },
    )


def _check_transcript_limits(payload: AnalysisRequest) -> None:
    if (
        len(payload.transcript_a.content) > settings.max_transcript_chars
        or len(payload.transcript_b.content) > settings.max_transcript_chars
    ):
        raise HTTPException(
            status_code=413,
            detail=f"Each transcript is limited to {settings.max_transcript_chars} characters.",
        )
