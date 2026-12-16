# Deployment

## Single-container deployment

The multi-stage `Dockerfile` builds the Vite client and copies its static output into the FastAPI image. Provide `GEMINI_API_KEY` through the platform's secret manager; never bake it into an image or pass it as a build argument.

```sh
docker build -t verity-deposition-review .
docker run --rm -p 8000:8000 \
  -e GEMINI_API_KEY \
  verity-deposition-review
```

`GET /api/health` is the readiness endpoint. The app binds to the platform's `PORT` (8000 by default). For local deployment without Docker, install dependencies, create `backend/.env`, then run `./run.sh start`.

The `render.yaml` blueprint demonstrates a Docker-based Render service. Supply its secret interactively in the Render dashboard and configure platform-side TLS and access controls before use. The blueprint does **not** add authentication, authorization, or rate limiting.

## Required production controls

The current app is a single-process prototype/reference implementation. Before internet-facing use, provide an authenticated gateway, authorization and tenant boundaries, rate limits, secure transport, secret management, appropriate data-processing approval, and an operational retention/incident plan. Do not run multiple application instances expecting review state to be shared: the current store is process-local and volatile.

## Configuration

See `backend/.env.example`:

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Backend-only Gemini Developer API credential; required for live analysis (also accepts `GOOGLE_API_KEY`) |
| `GEMINI_MODEL` | Extraction model ID |
| `GEMINI_TIMEOUT_SECONDS` | Provider request timeout |
| `MAX_TRANSCRIPT_CHARS` | Per-transcript character limit |
| `HIGH_PRIORITY_THRESHOLD` | High-priority boundary, 0 to 1 |
| `MEDIUM_PRIORITY_THRESHOLD` | Medium-priority boundary, below high threshold |
| `REVIEW_STORE_TTL_SECONDS` | Temporary result lifetime |
| `REVIEW_STORE_MAX_ITEMS` | Maximum in-process analyses |
| `CORS_ORIGINS` | Allowed browser origins (not an access-control mechanism) |
| `APP_VERSION` | Version returned by health/version APIs |

For cross-origin browser deployment, set `CORS_ORIGINS` to exact trusted origins. A same-origin frontend deployment does not require CORS.
