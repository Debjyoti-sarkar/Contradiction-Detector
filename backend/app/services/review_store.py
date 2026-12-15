from __future__ import annotations

from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from threading import RLock

from app.schemas.models import (
    AnalysisResult,
    Finding,
    ReviewStatus,
)


class ReviewStore:
    """Bounded, process-local store for findings and review metadata only."""

    def __init__(self, ttl_seconds: int, max_items: int) -> None:
        self._ttl = timedelta(seconds=ttl_seconds)
        self._max_items = max_items
        self._results: OrderedDict[str, tuple[datetime, AnalysisResult]] = OrderedDict()
        self._lock = RLock()

    def add(self, result: AnalysisResult) -> None:
        now = datetime.now(timezone.utc)
        with self._lock:
            self._purge(now)
            self._results[result.analysis_id] = (
                now,
                result.model_copy(deep=True),
            )
            self._results.move_to_end(result.analysis_id)
            while len(self._results) > self._max_items:
                self._results.popitem(last=False)

    def get(self, analysis_id: str) -> AnalysisResult | None:
        now = datetime.now(timezone.utc)
        with self._lock:
            self._purge(now)
            stored = self._results.get(analysis_id)
            if stored is None:
                return None
            self._results.move_to_end(analysis_id)
            return stored[1].model_copy(deep=True)

    def update_review(
        self,
        analysis_id: str,
        finding_id: str,
        status: ReviewStatus,
        reviewer_note: str,
    ) -> Finding | None:
        now = datetime.now(timezone.utc)
        with self._lock:
            self._purge(now)
            stored = self._results.get(analysis_id)
            if stored is None:
                return None
            result = stored[1]
            finding = next(
                (item for item in result.findings if item.finding_id == finding_id),
                None,
            )
            if finding is None:
                return None
            finding.review_status = status
            finding.reviewer_note = reviewer_note
            result.counts.requiring_review = sum(
                item.review_status == ReviewStatus.PENDING
                for item in result.findings
            )
            self._results[analysis_id] = (now, result)
            self._results.move_to_end(analysis_id)
            return finding.model_copy(deep=True)

    def _purge(self, now: datetime) -> None:
        expired = [
            analysis_id
            for analysis_id, (created, _) in self._results.items()
            if now - created > self._ttl
        ]
        for analysis_id in expired:
            self._results.pop(analysis_id, None)
