# Test strategy

Run backend tests from the backend directory:

```sh
./venv/bin/python -m pytest -q
```

The parameterized acceptance matrix covers TC-001 through TC-038, including location/presence, negation, identity and event alignment, temporal overlap, qualified statements, hypotheticals, non-witness questions, approximate intervals, and routine-versus-specific testimony. Additional engine tests cover exact quote verification and ambiguity, unverified/fabricated claims, deduplication, confidence reproducibility, and a multi-issue Marcus Webb regression.

API tests exercise health/configuration, validation, request-size and privacy behavior, mocked analysis, review changes, JSON/CSV/PDF exports, missing credentials, malformed extraction, and fabricated quotations. They use a test-only extractor fixture; they do not call Anthropic or represent fixture findings as production analysis.

Run frontend checks from `frontend/`:

```sh
npm run lint
npm run build
```

These are deterministic unit/contract checks, not a substitute for provider integration tests, browser-based assistive-technology testing, security review, or legal review. Live provider integration tests should use a dedicated non-production key and synthetic testimony only.
