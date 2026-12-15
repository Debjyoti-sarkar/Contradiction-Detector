# Architecture and API

## Request flow

1. The React/TypeScript client collects the witness name and two transcript texts. It can validate and analyze through the same-origin `/api` endpoints.
2. FastAPI checks request and per-transcript size limits. The extraction service sends the transcripts to the configured Anthropic model with instructions to treat testimony as untrusted data and return claims, not conclusions or confidence.
3. Pydantic validates extracted claims. Each quote must be found exactly and unambiguously in its source transcript; the verifier derives offsets and line numbers from the submitted text.
4. The deterministic reasoning engine compares verified witness claims, filters compatible or out-of-scope statements, classifies supported inconsistencies, and computes a review-priority score.
5. The API returns exact source quotations, classifications, rationale, score components, and limitations. The UI offers search, filters, evidence navigation, review status/notes, and API-generated exports.

## Components

- `frontend/src/App.tsx`: transcript workflow and results/review UI.
- `frontend/src/services/api.ts`: typed REST client; no provider credentials.
- `backend/app/routes/api.py`: HTTP endpoints.
- `backend/app/services/anthropic_extractor.py`: model-backed claim extraction.
- `backend/app/engine/`: quote verification, normalization, temporal alignment, comparison, and scoring.
- `backend/app/services/review_store.py`: bounded in-memory results and reviewer metadata.
- `backend/app/services/exports.py`: CSV/PDF generation; JSON export uses the result schema.

## State and limits

The API does not persist complete transcript bodies in its review store. Verified finding quotations and review information remain in process memory until TTL eviction, capacity eviction, or restart. This storage is not durable, encrypted, distributed, or tenant-isolated. Configure limits with `MAX_TRANSCRIPT_CHARS`, `REVIEW_STORE_TTL_SECONDS`, and `REVIEW_STORE_MAX_ITEMS`.

Requests are capped based on the transcript character limit; transcript content is capped independently. CORS origins are configured through `CORS_ORIGINS`, but CORS is not authentication. See [security](security.md) before deployment.

## API errors

- `413`: request body or transcript exceeds configured limits.
- `422`: invalid request schema or duplicate transcript labels/content.
- `502`: extraction response was malformed or unusable.
- `503`: the extraction provider is unavailable, including when no API key is configured.
- `404`: analysis/finding is unknown or its temporary result expired.

Validation errors intentionally omit submitted input values.
