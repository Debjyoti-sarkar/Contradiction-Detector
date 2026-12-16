import type {
  AnalysisRequest,
  AnalysisResult,
  ApiHealth,
  ClientConfig,
  ExportFormat,
  ReviewStatus,
  ReviewUpdate,
  TranscriptValidationResult,
} from '../types/api'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new ApiError('Unable to reach the Verity API. Check the connection and try again.')
  }

  if (!response.ok) {
    let message = `The API returned an error (${response.status}).`
    try {
      const body: unknown = await response.json()
      if (typeof body === 'object' && body !== null && 'detail' in body) {
        if (typeof body.detail === 'string') {
          message = body.detail
        } else if (Array.isArray(body.detail)) {
          message = body.detail
            .map((item) =>
              typeof item === 'object' && item !== null && 'msg' in item
                ? String(item.msg)
                : 'Invalid input.',
            )
            .join(' ')
        }
      }
    } catch {
      // Keep the status-based message for an empty or non-JSON response.
    }
    throw new ApiError(message, response.status)
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('The Verity API returned an invalid response.', response.status)
  }
}

export const api = {
  getHealth: () => request<ApiHealth>('/api/health'),
  getConfig: () => request<ClientConfig>('/api/config'),
  validate: (payload: AnalysisRequest) =>
    request<TranscriptValidationResult>('/api/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyze: (payload: AnalysisRequest) =>
    request<AnalysisResult>('/api/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAnalysis: (analysisId: string) =>
    request<AnalysisResult>(`/api/analyses/${encodeURIComponent(analysisId)}`),
  updateReview: (
    analysisId: string,
    findingId: string,
    reviewStatus: ReviewStatus,
    reviewerNote: string,
  ) =>
    request<ReviewUpdate>(
      `/api/analyses/${encodeURIComponent(analysisId)}/findings/${encodeURIComponent(findingId)}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          review_status: reviewStatus,
          reviewer_note: reviewerNote,
        }),
      },
    ),
}

export async function downloadExport(
  analysisId: string,
  format: ExportFormat,
): Promise<void> {
  let response: Response
  try {
    response = await fetch(
      `${API_BASE_URL}/api/analyses/${encodeURIComponent(analysisId)}/export/${format}`,
      { headers: { Accept: format === 'pdf' ? 'application/pdf' : format === 'csv' ? 'text/csv' : 'application/json' } },
    )
  } catch {
    throw new ApiError('Unable to reach the Verity API. Check the connection and try again.')
  }

  if (!response.ok) {
    throw new ApiError(`Export failed (${response.status}).`, response.status)
  }

  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)
  const filename = match ? decodeURIComponent(match[1]) : `verity-analysis.${format}`
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
