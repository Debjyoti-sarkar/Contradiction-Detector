from __future__ import annotations

from datetime import date, datetime
from enum import StrEnum
from typing import Annotated
from uuid import uuid4

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Polarity(StrEnum):
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"


class Modality(StrEnum):
    DEFINITE = "DEFINITE"
    PROBABLE = "PROBABLE"
    POSSIBLE = "POSSIBLE"
    UNCERTAIN = "UNCERTAIN"
    HYPOTHETICAL = "HYPOTHETICAL"


class TemporalPrecision(StrEnum):
    EXACT = "EXACT"
    APPROXIMATE = "APPROXIMATE"
    BROAD = "BROAD"
    UNKNOWN = "UNKNOWN"


class SpeakerRole(StrEnum):
    WITNESS = "WITNESS"
    ATTORNEY = "ATTORNEY"
    OTHER = "OTHER"
    UNKNOWN = "UNKNOWN"


class FindingCategory(StrEnum):
    DIRECT = "direct"
    INFERENTIAL = "inferential"


class ReviewPriority(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ReviewStatus(StrEnum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    REJECTED = "rejected"
    FLAGGED = "flagged"


class TranscriptInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    content: Annotated[str, StringConstraints(min_length=1, max_length=100_000)]

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Transcript text cannot be blank")
        return value


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    witness_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    transcript_a: TranscriptInput
    transcript_b: TranscriptInput

    @field_validator("witness_name")
    @classmethod
    def witness_name_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Witness name is required")
        return value

    @model_validator(mode="after")
    def transcripts_must_be_distinct(self) -> AnalysisRequest:
        if self.transcript_a.label.casefold() == self.transcript_b.label.casefold():
            raise ValueError("Transcript labels must be distinct")
        if self.transcript_a.content == self.transcript_b.content:
            raise ValueError("Transcript contents must be distinct")
        return self


class ExtractedClaim(BaseModel):
    model_config = ConfigDict(extra="ignore")

    claim_id: str = Field(default_factory=lambda: str(uuid4()))
    transcript_id: str = ""
    speaker: str | None = None
    speaker_role: SpeakerRole = SpeakerRole.UNKNOWN
    exact_quote: NonEmptyText
    subject: NonEmptyText
    predicate: NonEmptyText
    object: str | None = None
    polarity: Polarity = Polarity.POSITIVE
    event: str | None = None
    event_date: date | None = None
    time_period: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    temporal_precision: TemporalPrecision = TemporalPrecision.UNKNOWN
    modality: Modality = Modality.UNCERTAIN
    scope: str | None = None
    location: str | None = None
    location_scope: str | None = None
    people_involved: list[str] = Field(default_factory=list, max_length=20)
    source_context: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def time_range_is_ordered(self) -> ExtractedClaim:
        if self.start_time and self.end_time:
            start = self.start_time
            end = self.end_time
            if start.tzinfo != end.tzinfo:
                raise ValueError("Time range endpoints must use the same timezone")
            if start > end:
                raise ValueError("start_time must not be after end_time")
        return self


class ExtractionResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    claims: list[ExtractedClaim] = Field(max_length=200)


class EvidenceLocation(BaseModel):
    start_offset: int = Field(ge=0)
    end_offset: int = Field(gt=0)
    start_line: int = Field(ge=1)
    end_line: int = Field(ge=1)
    line_numbers_generated: bool = True


class VerifiedClaim(BaseModel):
    claim: ExtractedClaim
    transcript_label: str
    location: EvidenceLocation


class EvidenceQuote(BaseModel):
    transcript_id: str
    transcript_label: str
    exact_quote: str
    start_offset: int
    end_offset: int
    start_line: int
    end_line: int
    line_numbers_generated: bool


class ConfidenceComponents(BaseModel):
    proposition_match: float = Field(ge=0, le=1)
    incompatibility_strength: float = Field(ge=0, le=1)
    temporal_alignment: float = Field(ge=0, le=1)
    evidence_specificity: float = Field(ge=0, le=1)


class ConfidenceBreakdown(BaseModel):
    score: int = Field(ge=0, le=100)
    priority: ReviewPriority
    components: ConfidenceComponents
    formula: str
    explanation: str
    rules_applied: list[str]


class Finding(BaseModel):
    finding_id: str
    category: FindingCategory
    priority: ReviewPriority
    summary: str
    explanation: str
    classification_rationale: str
    quote_a: EvidenceQuote
    quote_b: EvidenceQuote
    confidence: ConfidenceBreakdown
    limitations: list[str] = Field(default_factory=list)
    review_status: ReviewStatus = ReviewStatus.PENDING
    reviewer_note: str = ""


class AnalysisCounts(BaseModel):
    direct: int = 0
    inferential: int = 0
    requiring_review: int = 0
    filtered_non_contradictions: int = 0


class AnalysisResult(BaseModel):
    analysis_id: str
    created_at: datetime
    engine_version: str
    witness_name: str
    transcript_a_label: str
    transcript_b_label: str
    counts: AnalysisCounts
    findings: list[Finding]
    limitations: list[str] = Field(default_factory=list)
    legal_use_disclaimer: str = (
        "Machine-generated investigative assistance only. Findings are not legal "
        "conclusions and do not determine whether any person is dishonest. "
        "Attorney review is required."
    )


class TranscriptValidationResult(BaseModel):
    valid: bool
    transcript_a_characters: int
    transcript_b_characters: int
    warnings: list[str] = Field(default_factory=list)


class ClientConfig(BaseModel):
    version: str
    max_transcript_chars: int
    supported_file_types: list[str] = [".txt"]
    analysis_available: bool
    confidence_is_review_priority: bool = True


class ReviewUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    review_status: ReviewStatus
    reviewer_note: Annotated[str, StringConstraints(max_length=4000)] = ""


class ReviewUpdateResponse(BaseModel):
    analysis_id: str
    finding_id: str
    review_status: ReviewStatus
    reviewer_note: str


class ErrorResponse(BaseModel):
    detail: str
