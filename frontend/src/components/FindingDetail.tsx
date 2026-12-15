import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../services/api'
import type {
  EvidenceQuote,
  Finding,
  FindingCategory,
  ReviewPriority,
  ReviewStatus,
} from '../types/api'
import { Icon } from './Icon'

const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: 'Pending review',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  flagged: 'Flagged for investigation',
}

function getErrorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Please try again.'
}

function FindingTypeBadge({ category }: { category: FindingCategory }) {
  return (
    <span className={`finding-type finding-type--${category}`}>
      {category === 'direct' ? 'Direct contradiction' : 'Inferential tension'}
    </span>
  )
}

function PriorityBadge({ priority }: { priority: ReviewPriority }) {
  return <span className={`priority priority--${priority}`}>{priority} priority</span>
}

function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span className={`review-status review-status--${status}`}>
      {REVIEW_STATUS_LABELS[status]}
    </span>
  )
}

function formatCitation(quote: EvidenceQuote): string {
  const lineLabel =
    quote.start_line === quote.end_line
      ? `line ${quote.start_line}`
      : `lines ${quote.start_line}–${quote.end_line}`
  return `${quote.transcript_label}, ${lineLabel}: “${quote.exact_quote}”`
}

function CitationButton({ quote }: { quote: EvidenceQuote }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const citation = formatCitation(quote)

  useEffect(() => () => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current)
  }, [])

  async function copyCitation() {
    setError('')
    setCopied(false)
    if (resetTimer.current) window.clearTimeout(resetTimer.current)
    try {
      await navigator.clipboard.writeText(citation)
      setCopied(true)
      resetTimer.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard access failed. Select the quotation to copy it manually.')
    }
  }

  return (
    <div className="citation-action">
      <button
        aria-label={`${copied ? 'Citation copied' : 'Copy citation'}: ${quote.transcript_label}, lines ${quote.start_line} to ${quote.end_line}`}
        className="copy-citation"
        onClick={copyCitation}
        type="button"
      >
        <Icon name={copied ? 'check' : 'copy'} />
        <span>{copied ? 'Copied' : 'Copy citation'}</span>
      </button>
      {error ? <span className="citation-error" role="alert">{error}</span> : null}
      <span aria-live="polite" className="sr-only">{copied ? 'Citation copied to clipboard.' : ''}</span>
    </div>
  )
}

function EvidenceQuoteCard({
  quote,
  side,
}: {
  quote: EvidenceQuote
  side: 'a' | 'b'
}) {
  const lineLabel =
    quote.start_line === quote.end_line
      ? `Line ${quote.start_line}`
      : `Lines ${quote.start_line}–${quote.end_line}`

  return (
    <blockquote className={`evidence-quote evidence-quote--${side}`}>
      <header className="quote-card-header">
        <span className={`quote-letter quote-letter--${side}`}>{side.toUpperCase()}</span>
        <div className="quote-source">
          <strong>{quote.transcript_label}</strong>
          <span>Source {side.toUpperCase()}</span>
        </div>
        <span className="source-location citation-mono">
          {lineLabel} · generated
        </span>
      </header>
      <p className="quote-exact">{quote.exact_quote}</p>
      <CitationButton quote={quote} />
    </blockquote>
  )
}

interface FindingDetailProps {
  finding: Finding
  onReview: (status: ReviewStatus, note: string) => Promise<void>
  onShowEvidence: () => void
}

export function FindingDetail({
  finding,
  onReview,
  onShowEvidence,
}: FindingDetailProps) {
  const [note, setNote] = useState(finding.reviewer_note)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function saveReview(status: ReviewStatus) {
    setBusy(true)
    setError('')
    try {
      await onReview(status, note)
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function saveNotes() {
    await saveReview(finding.review_status)
  }

  const suggestedQuestion =
    `You stated, “${finding.quote_a.exact_quote}” in ${finding.quote_a.transcript_label}, ` +
    `and “${finding.quote_b.exact_quote}” in ${finding.quote_b.transcript_label}. ` +
    'Could you help explain the difference between those statements?'

  return (
    <article className="finding-detail">
      <div className="detail-eyebrow">
        <span>FINDING {finding.finding_id.slice(0, 8).toUpperCase()}</span>
        <ReviewStatusBadge status={finding.review_status} />
      </div>
      <h3>{finding.summary}</h3>
      <div className="badge-row">
        <FindingTypeBadge category={finding.category} />
        <PriorityBadge priority={finding.priority} />
      </div>

      <section className="synthesis-card" aria-labelledby="synthesis-heading">
        <div className="synthesis-card-heading">
          <span className="synthesis-icon"><Icon name="activity" /></span>
          <div>
            <span className="section-kicker">ANALYTICAL SYNTHESIS</span>
            <h4 id="synthesis-heading">Why these statements were paired</h4>
          </div>
        </div>
        <div className="synthesis-part">
          <span className="synthesis-step">01</span>
          <div>
            <h5>Core conflict</h5>
            <p>{finding.classification_rationale}</p>
          </div>
        </div>
        <div className="synthesis-part">
          <span className="synthesis-step">02</span>
          <div>
            <h5>Factual discrepancy</h5>
            <p>{finding.explanation}</p>
          </div>
        </div>
        <div className="synthesis-part synthesis-part--question">
          <span className="synthesis-step">03</span>
          <div>
            <h5>Suggested cross-examination question</h5>
            <p>{suggestedQuestion}</p>
            <span className="template-disclaimer">
              Neutral draft built from verified quotations, not model-generated legal advice.
              Review and adapt before use.
            </span>
          </div>
        </div>
      </section>

      <div className="evidence-heading">
        <div>
          <span className="section-kicker">SOURCE EVIDENCE</span>
          <h4>Exact testimony</h4>
        </div>
        <button className="text-button" onClick={onShowEvidence} type="button">
          Compare in transcripts <Icon name="arrow" />
        </button>
      </div>
      <div className="evidence-quote-grid">
        <EvidenceQuoteCard quote={finding.quote_a} side="a" />
        <EvidenceQuoteCard quote={finding.quote_b} side="b" />
      </div>

      <section className="confidence-block" aria-labelledby="priority-heading">
        <div className="confidence-title">
          <div>
            <span id="priority-heading">BACKEND-CALCULATED REVIEW PRIORITY</span>
            <strong className="score-mono">{finding.confidence.score}<small>/100</small></strong>
          </div>
          <PriorityBadge priority={finding.confidence.priority} />
        </div>
        <p>{finding.confidence.explanation}</p>
        <div className="score-breakdown" aria-label="Review priority components">
          {Object.entries(finding.confidence.components).map(([name, value]) => (
            <div key={name}>
              <span>{name.replaceAll('_', ' ')}</span>
              <strong className="score-mono">{value.toFixed(2)}</strong>
            </div>
          ))}
        </div>
        <details className="score-rules">
          <summary>Scoring method and contributing rules</summary>
          <p>{finding.confidence.formula}</p>
          <ul>
            {finding.confidence.rules_applied.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        </details>
      </section>

      {finding.limitations.length > 0 ? (
        <section className="limitations-block">
          <strong>Limitations to consider</strong>
          <ul>{finding.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      ) : null}

      <section className="review-block">
        <div className="review-heading">
          <span className="section-kicker">HUMAN REVIEW</span>
          <h4>Record your assessment</h4>
        </div>
        <label className="field-label" htmlFor={`review-note-${finding.finding_id}`}>
          Reviewer notes
        </label>
        <textarea
          id={`review-note-${finding.finding_id}`}
          value={note}
          maxLength={4000}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Record the basis for your review decision."
        />
        {error ? <p className="field-error" role="alert">{error}</p> : null}
        <div className="review-actions">
          <button className="button button--secondary" disabled={busy} onClick={saveNotes} type="button">
            Save notes
          </button>
          <button className="button button--quiet" disabled={busy} onClick={() => saveReview('flagged')} type="button">
            Flag for investigation
          </button>
          <button className="button button--quiet-danger" disabled={busy} onClick={() => saveReview('rejected')} type="button">
            Reject
          </button>
          <button className="button button--primary" disabled={busy} onClick={() => saveReview('confirmed')} type="button">
            <Icon name="check" /> {busy ? 'Saving…' : 'Confirm finding'}
          </button>
        </div>
        {finding.review_status !== 'pending' ? (
          <button className="reopen-review" disabled={busy} onClick={() => saveReview('pending')} type="button">
            Return to pending review
          </button>
        ) : null}
      </section>
      <p className="detail-disclaimer">Review status does not modify the original machine-generated finding.</p>
    </article>
  )
}
