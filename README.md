# Verity — Deposition Review

Verity compares two deposition transcripts and presents quote-verified direct and inferential inconsistencies for human review. Extraction uses the Anthropic API; classification and review-priority scoring run independently in the backend. Findings are investigative aids, not legal conclusions.

## Requirements

- Python 3.10 or later
- Node.js 22 or later and npm
- An Anthropic API key for live extraction

The key belongs only in `backend/.env`. The frontend never receives it. Copy `backend/.env.example` to `backend/.env` and set `ANTHROPIC_API_KEY`. Without a key, health, validation, and the interface remain available, but analysis returns an explicit unavailable error; no mock findings are generated.

## Local development

```sh
python3 -m venv backend/venv
backend/venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
cp backend/.env.example backend/.env
# Add ANTHROPIC_API_KEY to backend/.env
./run.sh dev
```

Open <http://127.0.0.1:5173>. The API listens on <http://127.0.0.1:8000>; its interactive schema is at `/docs`.

To run as one built web application on port 8000:

```sh
./run.sh start
```

The `start` command builds the frontend and serves it from FastAPI. Set `PORT` when the deployment platform supplies a port. Use `PYTHON_BIN` to select a Python executable; `API_HOST`, `API_PORT`, `FRONTEND_HOST`, and `FRONTEND_PORT` configure development servers.

## Tests and checks

```sh
cd backend && ./venv/bin/python -m pytest -q
cd frontend && npm run lint && npm run build
```

Tests replace the extraction client with a deterministic test fixture. This is test-only; the running application never substitutes example results for a real model response.

## API overview

- `GET /api/health`, `GET /api/version`, `GET /api/config`
- `POST /api/validate`, `POST /api/analyze`
- `GET /api/analyses/{analysis_id}`
- `PATCH /api/analyses/{analysis_id}/findings/{finding_id}/review`
- `GET /api/analyses/{analysis_id}/export/{pdf|csv|json}`

Requests contain a witness name and two labeled plain-text transcripts. Transcript text is sent to the configured extraction provider for claim extraction. See [architecture](docs/architecture.md), [scoring](docs/scoring.md), [testing](docs/testing.md), [security](docs/security.md), and [deployment](docs/deployment.md).

## Operational limitations

Review state is held in bounded, process-local memory for a configurable TTL; it is lost on restart and is not shared across instances. This deployment is a single-process reference implementation, not a multi-tenant production service. **Do not expose it directly to the public internet or use it for confidential case material until authentication, authorization, rate limiting, secure session handling, and an appropriate data-retention/provider review have been implemented at an access-control gateway.** CORS is not access control. See [security notes](docs/security.md).
# Contradiction-Detector-
