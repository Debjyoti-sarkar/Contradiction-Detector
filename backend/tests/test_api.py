from __future__ import annotations

import json
from dataclasses import replace
from types import SimpleNamespace

import pytest
from google.genai import errors
from fastapi.testclient import TestClient

from app.config import get_settings, settings
from app.main import app
from app.schemas.models import Modality, Polarity
from app.services.gemini_extractor import GeminiExtractor
from app.services.review_store import ReviewStore
from conftest import make_claim

QUOTE_A = "I was at home all evening."
QUOTE_B = "I left home that evening to buy groceries."
TEXT_A = f"Q. Where were you that evening?\nA. {QUOTE_A}"
TEXT_B = f"Q. What happened that evening?\nA. {QUOTE_B}"


class FixtureExtractor:
    def extract(self, transcript_id, transcript_label, transcript_text, witness_name):
        if transcript_label == "First deposition":
            return [
                make_claim(
                    QUOTE_A,
                    predicate="continuous_presence",
                    object="home",
                    event="March 14 evening",
                    event_date=None,
                    time_period="evening",
                    modality=Modality.DEFINITE,
                )
            ]
        return [
            make_claim(
                QUOTE_B,
                predicate="departure_from",
                object="home",
                event="March 14 evening",
                event_date=None,
                time_period="evening",
                modality=Modality.POSSIBLE,
            )
        ]


class BrokenModels:
    def generate_content(self, **kwargs):
        return SimpleNamespace(text='{"claims": [')


def _payload(text_a: str = TEXT_A, text_b: str = TEXT_B) -> dict:
    return {
        "witness_name": "Jordan Lee",
        "transcript_a": {"label": "First deposition", "content": text_a},
        "transcript_b": {"label": "Second deposition", "content": text_b},
    }


@pytest.fixture
def client():
    app.state.extractor = FixtureExtractor()
    app.state.review_store = ReviewStore(ttl_seconds=3600, max_items=10)
    with TestClient(app) as test_client:
        yield test_client


def test_health_config_and_version_are_safe(client: TestClient) -> None:
    assert client.get("/api/health").json()["status"] == "ok"
    config = client.get("/api/config").json()
    assert config["supported_file_types"] == [".txt"]
    assert "GEMINI_API_KEY" not in json.dumps(config)
    assert "GOOGLE_API_KEY" not in json.dumps(config)
    assert client.get("/api/version").json()["version"] == settings.version


def test_api_responses_include_security_and_cache_headers(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["cache-control"] == "no-store"


def test_google_api_key_environment_variable_configures_gemini(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("GOOGLE_API_KEY", "test-google-key")
    assert get_settings().gemini_api_key == "test-google-key"


def test_validation_accepts_two_distinct_plain_text_transcripts(client: TestClient) -> None:
    response = client.post("/api/validate", json=_payload())
    assert response.status_code == 200
    data = response.json()
    assert data["valid"] is True
    assert data["transcript_a_characters"] == len(TEXT_A)
    assert data["transcript_b_characters"] == len(TEXT_B)


def test_validation_rejects_empty_or_identically_labelled_input(client: TestClient) -> None:
    empty = _payload(text_a="  ")
    assert client.post("/api/validate", json=empty).status_code == 422
    duplicate_labels = _payload()
    duplicate_labels["transcript_b"]["label"] = "First deposition"
    assert client.post("/api/validate", json=duplicate_labels).status_code == 422


def test_invalid_request_does_not_echo_transcript_text(client: TestClient) -> None:
    secret_marker = "CONFIDENTIAL_SENTINEL_9ZQ"
    response = client.post(
        "/api/validate",
        json=_payload(text_a=f"{secret_marker}{'x' * 100_001}"),
    )
    assert response.status_code == 422
    assert secret_marker not in response.text
    assert "input" not in response.text


def test_body_limit_returns_structured_413(client: TestClient) -> None:
    request_data = _payload(text_a="x" * 230_000, text_b="y" * 230_000)
    response = client.post("/api/validate", json=request_data)
    assert response.status_code == 413
    assert response.json()["detail"] == "Request body exceeds the allowed size."


def test_analysis_runs_extraction_then_independent_classification(client: TestClient) -> None:
    response = client.post("/api/analyze", json=_payload())
    assert response.status_code == 200
    result = response.json()
    assert result["counts"]["direct"] == 1
    assert result["findings"][0]["category"] == "direct"
    assert result["findings"][0]["quote_a"]["exact_quote"] == QUOTE_A
    assert result["findings"][0]["quote_b"]["exact_quote"] == QUOTE_B
    assert result["findings"][0]["confidence"]["score"] >= 0
    assert result["findings"][0]["review_status"] == "pending"
    assert TEXT_A not in response.text


def test_review_changes_status_and_notes_without_mutating_machine_finding(client: TestClient) -> None:
    analysis = client.post("/api/analyze", json=_payload()).json()
    finding = analysis["findings"][0]
    original_summary = finding["summary"]
    original_score = finding["confidence"]["score"]
    updated = client.patch(
        f"/api/analyses/{analysis['analysis_id']}/findings/{finding['finding_id']}/review",
        json={"review_status": "rejected", "reviewer_note": "The date needs confirmation."},
    )
    assert updated.status_code == 200
    assert updated.json()["review_status"] == "rejected"
    refreshed = client.get(f"/api/analyses/{analysis['analysis_id']}").json()
    reviewed = refreshed["findings"][0]
    assert reviewed["review_status"] == "rejected"
    assert reviewed["reviewer_note"] == "The date needs confirmation."
    assert reviewed["summary"] == original_summary
    assert reviewed["confidence"]["score"] == original_score
    assert refreshed["counts"]["requiring_review"] == 0


def test_review_rejects_unknown_analysis_or_finding(client: TestClient) -> None:
    response = client.patch(
        "/api/analyses/missing/findings/missing/review",
        json={"review_status": "confirmed", "reviewer_note": ""},
    )
    assert response.status_code == 404


@pytest.mark.parametrize(
    ("format_name", "content_type", "prefix"),
    [
        ("json", "application/json", b"{"),
        ("csv", "text/csv", b"\xef\xbb\xbf"),
        ("pdf", "application/pdf", b"%PDF-"),
    ],
)
def test_exports_are_real_reports(client: TestClient, format_name, content_type, prefix) -> None:
    analysis = client.post("/api/analyze", json=_payload()).json()
    response = client.get(
        f"/api/analyses/{analysis['analysis_id']}/export/{format_name}"
    )
    assert response.status_code == 200
    assert content_type in response.headers["content-type"]
    assert response.content.startswith(prefix)


def test_expired_analysis_cannot_be_exported(client: TestClient) -> None:
    analysis = client.post("/api/analyze", json=_payload()).json()
    app.state.review_store = ReviewStore(ttl_seconds=0, max_items=10)
    assert client.get(
        f"/api/analyses/{analysis['analysis_id']}/export/json"
    ).status_code == 404


def test_missing_gemini_key_returns_clear_service_error(client: TestClient) -> None:
    app.state.extractor = GeminiExtractor(
        config=replace(settings, gemini_api_key=None)
    )
    response = client.post("/api/analyze", json=_payload())
    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]
    assert "mock" not in response.text.lower()


def test_malformed_model_json_returns_gateway_error(client: TestClient) -> None:
    app.state.extractor = GeminiExtractor(
        config=replace(settings, gemini_api_key="test-key"),
        client=SimpleNamespace(models=BrokenModels()),
    )
    response = client.post("/api/analyze", json=_payload())
    assert response.status_code == 502
    assert "invalid extraction response" in response.json()["detail"]


def test_unavailable_gemini_model_returns_actionable_error(client: TestClient) -> None:
    class UnavailableModels:
        def generate_content(self, **kwargs):
            raise errors.APIError(
                404,
                {"error": {"code": 404, "message": "model not found"}},
            )

    app.state.extractor = GeminiExtractor(
        config=replace(settings, gemini_api_key="test-key"),
        client=SimpleNamespace(models=UnavailableModels()),
    )
    response = client.post("/api/analyze", json=_payload())

    assert response.status_code == 503
    assert "GEMINI_MODEL" in response.json()["detail"]
    assert "gemini-3.5-flash-lite" in response.json()["detail"]


def test_transient_gemini_error_is_retried_once() -> None:
    class FlakyModels:
        def __init__(self):
            self.calls = 0

        def generate_content(self, **kwargs):
            self.calls += 1
            if self.calls == 1:
                raise errors.APIError(
                    503,
                    {"error": {"code": 503, "message": "temporarily unavailable"}},
                )
            return SimpleNamespace(text='{"claims":[]}')

    models = FlakyModels()
    extractor = GeminiExtractor(
        config=replace(settings, gemini_api_key="test-key"),
        client=SimpleNamespace(models=models),
    )

    assert extractor.extract("id", "label", TEXT_A, "Jordan Lee") == []
    assert models.calls == 2


def test_gemini_extractor_requests_json_and_preserves_claims() -> None:
    class FixtureModels:
        def __init__(self):
            self.request = None

        def generate_content(self, **kwargs):
            self.request = kwargs
            return SimpleNamespace(text='{"claims":[]}')

    models = FixtureModels()
    extractor = GeminiExtractor(
        config=replace(settings, gemini_api_key="test-key"),
        client=SimpleNamespace(models=models),
    )

    claims = extractor.extract("transcript-id", "Deposition A", TEXT_A, "Jordan Lee")

    assert claims == []
    assert models.request["model"] == settings.gemini_model
    assert models.request["config"].response_mime_type == "application/json"


def test_unverified_extraction_claim_is_omitted_from_analysis(client: TestClient) -> None:
    class FabricatingExtractor:
        def extract(self, transcript_id, transcript_label, transcript_text, witness_name):
            return [
                make_claim(
                    "I secretly left the building at midnight.",
                    predicate="departure_from",
                    object="home",
                )
            ]

    app.state.extractor = FabricatingExtractor()
    response = client.post("/api/analyze", json=_payload())
    assert response.status_code == 200
    result = response.json()
    assert result["findings"] == []
    assert any("excluded" in limitation for limitation in result["limitations"])
