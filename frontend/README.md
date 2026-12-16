# Verity — Deposition Review

React, TypeScript, Vite, and Tailwind CSS frontend for reviewing deposition records. The frontend does not contain sample cases or findings; it renders records returned by the Verity API.

## Run locally

```sh
npm ci
npm run dev
```

During development, `/api` requests are proxied to `http://127.0.0.1:8000`. Set `VITE_API_PROXY_TARGET` when the FastAPI server uses a different address. For a separately hosted API, set `VITE_API_BASE_URL` to its origin when building the frontend.

```sh
npm run build
npm run lint
```

## FastAPI contract

The existing backend does not yet expose routes. The frontend API client in `src/services/api.ts` expects these JSON endpoints:

| Method | Path | Expected response |
| --- | --- | --- |
| `GET` | `/api/cases` | `CaseSummary[]` |
| `GET` | `/api/cases/{case_id}` | `CaseDetail` |
| `POST` | `/api/cases/{case_id}/analysis` | Completed `CaseDetail` |
| `PUT` | `/api/transcripts/{transcript_id}` | `{ "id": string, "transcript_text": string }` |
| `PATCH` | `/api/findings/{finding_id}/review` | `{ "review_status": "pending" \| "confirmed" \| "dismissed" }` |

`CaseDetail` extends `CaseSummary` with `sessions` and `findings`. Each session has `id`, `label`, `date`, `transcript_id`, and `transcript_text` (plus optional `location` and `pages`). Each finding has `id`, `type` (`direct` or `inferential`), `severity` (`high`, `medium`, or `low`), `confidence_score` (0–100 as calculated by the backend), `confidence_explanation`, `summary`, `review_status`, and `quote_a`/`quote_b`. Each quote includes `session_id`, exact `text`, and optional `page`, `line_start`, and `line_end`.

The analysis service is the source of confidence scores and explanations; the browser only displays those values. Keep all model credentials, including Google Gemini API keys, on the server. An empty case or findings response remains empty in the UI—no demo analysis is substituted.
