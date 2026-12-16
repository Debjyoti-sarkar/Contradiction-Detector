import type { FindingCategory, ReviewPriority, ReviewStatus } from '../types/api'
import { CATEGORY_LABELS, PRIORITY_LABELS, REVIEW_STATUS_LABELS } from '../lib/format'

export function FindingTypeBadge({ category }: { category: FindingCategory }) {
  return (
    <span className={`badge badge--${category}`}>
      <span className="badge-dot" aria-hidden="true" />
      {CATEGORY_LABELS[category]}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: ReviewPriority }) {
  return <span className={`badge badge--priority-${priority}`}>{PRIORITY_LABELS[priority]}</span>
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`status-chip status-chip--${status}`}>{REVIEW_STATUS_LABELS[status]}</span>
}
