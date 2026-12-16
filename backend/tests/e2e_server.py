"""Test-only server for browser end-to-end tests.

Runs the real FastAPI application (built frontend, routes, engine, exports)
with the model extraction client replaced by a deterministic fixture. This file
is never imported by the production application.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("GEMINI_API_KEY", "e2e-fixture-not-a-real-key")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import uvicorn  # noqa: E402

from app.main import app  # noqa: E402
from app.schemas.models import Modality, Polarity  # noqa: E402
from conftest import make_claim  # noqa: E402

FIXTURES = {
    "I was at home all evening.": dict(
        predicate="continuous_presence", object="home", event="March 14 evening",
        event_date=None, time_period="evening", modality=Modality.DEFINITE,
    ),
    "I left home that evening to buy groceries.": dict(
        predicate="departure_from", object="home", event="March 14 evening",
        event_date=None, time_period="evening", modality=Modality.POSSIBLE,
    ),
    "I paid the invoice in full on Friday.": dict(
        predicate="pay", object="invoice", event="invoice payment",
        time_period="Friday", polarity=Polarity.POSITIVE,
    ),
    "I did not pay that invoice on Friday.": dict(
        predicate="pay", object="invoice", event="invoice payment",
        time_period="Friday", polarity=Polarity.NEGATIVE,
    ),
}


class FixtureExtractor:
    def extract(self, transcript_id, transcript_label, transcript_text, witness_name):
        return [
            make_claim(quote, **fields)
            for quote, fields in FIXTURES.items()
            if quote in transcript_text
        ]


app.state.extractor = FixtureExtractor()

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("E2E_PORT", "8765")))
