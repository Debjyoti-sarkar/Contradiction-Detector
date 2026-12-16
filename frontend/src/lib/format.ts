import { ApiError } from '../services/api'
import type { FindingCategory, ReviewPriority, ReviewStatus } from '../types/api'

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: 'Pending review',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  flagged: 'Flagged',
}

export const CATEGORY_LABELS: Record<FindingCategory, string> = {
  direct: 'Direct contradiction',
  inferential: 'Inferential tension',
}

export const PRIORITY_LABELS: Record<ReviewPriority, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
}

export function getErrorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Please try again.'
}

export function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(date)
}

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase()
}
