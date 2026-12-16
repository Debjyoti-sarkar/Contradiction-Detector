import { useEffect, useRef, useState } from 'react'
import { getErrorMessage, shortId } from '../lib/format'
import type { EvidenceQuote, Finding, ReviewPriority, ReviewStatus } from '../types/api'
import { FindingTypeBadge, PriorityBadge, ReviewStatusBadge } from './Badges'
import { Icon } from './Icon'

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
  const resetTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current)
  }, [])

  async function copyCitation() {
    setError('')
    setCopied(false)
    if (resetTimer.current) window.clearTimeout(resetTimer.current)
    try {
      await navigator.clipboard.writeText(formatCitation(quote))
      setCopied(true)
      resetTimer.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard unavailable. Select the quotation to copy it manually.')
    }
  }

  return (
    <div className="citation-action">
      <button
        aria-label={`${copied ? 'Citation copied' : 'Copy citation'}: ${quote.transcript_label}, lines ${quote.start_line} to ${quote.end_line}`}
        className={`button button--ghost button--sm ${copied ? 'button--copied' : ''}`}
        onClick={copyCitation}
        type="button"
      >
        <Icon name={copied ? 'check' : 'copy'} />
        <span>{copied ? 'Copied' : 'Copy citation'}</span>
      </button>
      {error ? <span className="field-error" role="alert">{error}</span> : null}
    </div>
  )
}

function EvidenceQuoteCard({ quote, side }: { quote: EvidenceQuote; side: 'a' | 'b' }) {
  const lineLabel =
    quote.start_line === quote.end_line ? `Line ${quote.start_line}` : `Lines ${quote.start_line}–${quote.end_line}`
  return (
    <blockquote className={`quote-card quote-card--${side}`}>
      <header>
        <span className={`side-tag side-tag--${side}`} aria-hidden="true">{side.toUpperCase()}</span>
        <div className="editor-title">
          <strong>{quote.transcript_label}</strong>
          <span className="mono">{lineLabel}</span>
        </div>
      </header>
      <p className="quote-text">{quote.exact_quote}</p>
      <CitationButton quote={quote} />
    </blockquote>
  )
}

function ScoreRing({ score, priority }: { score: number; priority: ReviewPriority }) {
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, score))
  return (
    <div className={`score-ring score-ring--${priority}`} role="img" aria-label={`Review priority score ${clamped} out of 100`}>
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle className="score-ring-track" cx="40" cy="40" r={radius} />
        <circle
          className="score-ring-value"
          cx="40"
          cy="40"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </svg>
      <span className="score-ring-label mono">{clamped}</span>
    </div>
  )
}

interface FindingDetailProps {
  finding: Finding
  onReview: (status: ReviewStatus, note: string) => Promise<void>
  onShowEvidence: () => void
}

export function FindingDetail({ finding, onReview, onShowEvidence }: FindingDetailProps) {
  const [note, setNote] = useState(finding.reviewer_note)
  const [busy, setBusy] = useState<ReviewStatus | null>(null)
  const [error, setError] = useState('')

  async function saveReview(status: ReviewStatus) {
    setBusy(status)
    setError('')
    try {
      await onReview(status, note)
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setBusy(null)
    }
  }

  const suggestedQuestion =
    `You stated, “${finding.quote_a.exact_quote}” in ${finding.quote_a.transcript_label}, ` +
    `and “${finding.quote_b.exact_quote}” in ${finding.quote_b.transcript_label}. ` +
    'Could you help explain the difference between those statements?'
  const noteDirty = note !== finding.reviewer_note

  return (
    <article className="detail glass" aria-labelledby="finding-detail-title" data-testid="finding-detail">
      <div className="detail-top">
        <span className="mono detail-id">FINDING · {shortId(finding.finding_id)}</span>
        <ReviewStatusBadge status={finding.review_status} />
      </div>
      <h3 id="finding-detail-title">{finding.summary}</h3>
      <div className="badge-row">
        <FindingTypeBadge category={finding.category} />
        <PriorityBadge priority={finding.priority} />
      </div>

      <div className="evidence-head">
        <span className="kicker">Source evidence</span>
        <button className="link-button" onClick={onShowEvidence} type="button">
          View in context <Icon name="arrow" />
        </button>
      </div>
      <div className="quote-grid">
        <EvidenceQuoteCard quote={finding.quote_a} side="a" />
        <span className="quote-versus" aria-hidden="true">vs</span>
        <EvidenceQuoteCard quote={finding.quote_b} side="b" />
      </div>

      <section className="synthesis" aria-labelledby="synthesis-heading">
        <h4 id="synthesis-heading" className="kicker">Analytical synthesis</h4>
        <div className="synthesis-item">
          <span className="synthesis-num mono">01</span>
          <div><h5>Core conflict</h5><p>{finding.classification_rationale}</p></div>
        </div>
        <div className="synthesis-item">
          <span className="synthesis-num mono">02</span>
          <div><h5>Factual discrepancy</h5><p>{finding.explanation}</p></div>
        </div>
        <div className="synthesis-item synthesis-item--question">
          <span className="synthesis-num mono">03</span>
          <div>
            <h5>Suggested cross-examination question</h5>
            <p className="question-text">{suggestedQuestion}</p>
            <small>Neutral draft built from verified quotations — not legal advice. Adapt before use.</small>
          </div>
        </div>
      </section>

      <section className="score-panel" aria-labelledby="priority-heading">
        <ScoreRing score={finding.confidence.score} priority={finding.confidence.priority} />
        <div className="score-panel-body">
          <span id="priority-heading" className="kicker">Review priority (engine-calculated)</span>
          <p>{finding.confidence.explanation}</p>
          <div className="score-bars" aria-label="Review priority components">
            {Object.entries(finding.confidence.components).map(([name, value]) => (
              <div key={name} className="score-bar">
                <span>{name.replaceAll('_', ' ')}</span>
                <span className="score-bar-track"><span style={{ width: `${Math.round(value * 100)}%` }} /></span>
                <strong className="mono">{value.toFixed(2)}</strong>
              </div>
            ))}
          </div>
          <details className="disclosure">
            <summary>Scoring method &amp; applied rules</summary>
            <p className="mono small">{finding.confidence.formula}</p>
            <ul>{finding.confidence.rules_applied.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </details>
        </div>
      </section>

      {finding.limitations.length > 0 ? (
        <section className="callout callout--warning">
          <Icon name="warning" />
          <div>
            <strong>Limitations to consider</strong>
            <ul>{finding.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>
      ) : null}

      <section className="review-panel" aria-labelledby="review-heading">
        <h4 id="review-heading" className="kicker">Human review</h4>
        <label className="field-label" htmlFor={`review-note-${finding.finding_id}`}>Reviewer notes</label>
        <textarea
          id={`review-note-${finding.finding_id}`}
          className="text-input review-note"
          value={note}
          maxLength={4000}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Record the basis for your review decision…"
        />
        {error ? <p className="field-error" role="alert"><Icon name="circle-alert" /> {error}</p> : null}
        <div className="review-actions">
          <button className="button button--ghost" disabled={busy !== null || !noteDirty} onClick={() => saveReview(finding.review_status)} type="button">
            {busy === finding.review_status && noteDirty ? 'Saving…' : 'Save notes'}
          </button>
          <span className="review-spacer" />
          <button className="button button--soft-warning" disabled={busy !== null} onClick={() => saveReview('flagged')} type="button" aria-pressed={finding.review_status === 'flagged'}>
            <Icon name="warning" /> Flag
          </button>
          <button className="button button--soft-danger" disabled={busy !== null} onClick={() => saveReview('rejected')} type="button" aria-pressed={finding.review_status === 'rejected'}>
            <Icon name="close" /> Reject
          </button>
          <button className="button button--primary" disabled={busy !== null} onClick={() => saveReview('confirmed')} type="button" aria-pressed={finding.review_status === 'confirmed'}>
            <Icon name="check" /> {busy === 'confirmed' ? 'Saving…' : 'Confirm'}
          </button>
        </div>
        {finding.review_status !== 'pending' ? (
          <button className="link-button reopen" disabled={busy !== null} onClick={() => saveReview('pending')} type="button">
            <Icon name="rotate" /> Return to pending review
          </button>
        ) : null}
      </section>
      <p className="fine-print">Review status never modifies the original machine-generated finding.</p>
    </article>
  )
}
