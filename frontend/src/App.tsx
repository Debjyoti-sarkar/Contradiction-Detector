import { useEffect, useMemo, useState } from 'react'
import { Icon } from './components/Icon'
import { ApiError, api, downloadExport } from './services/api'
import type {
  AnalysisRequest,
  AnalysisResult,
  ClientConfig,
  ExportFormat,
  Finding,
  FindingCategory,
  ReviewPriority,
  ReviewStatus,
  TranscriptInput,
} from './types/api'
import './App.css'

type ServiceState = 'connecting' | 'ready' | 'unavailable'
type FindingFilter =
  | 'all'
  | FindingCategory
  | ReviewPriority
  | ReviewStatus

const DEFAULT_MAX_CHARS = 100_000
const EMPTY_FINDINGS: Finding[] = []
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

function isFindingFilter(value: string): value is FindingFilter {
  return (
    value === 'all' ||
    value === 'direct' ||
    value === 'inferential' ||
    value === 'high' ||
    value === 'medium' ||
    value === 'low' ||
    value === 'pending' ||
    value === 'confirmed' ||
    value === 'rejected' ||
    value === 'flagged'
  )
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(date)
}

function FindingTypeBadge({ category }: { category: FindingCategory }) {
  return (
    <span className={`finding-type finding-type--${category}`}>
      {category === 'direct' ? 'Direct contradiction' : 'Inferential contradiction'}
    </span>
  )
}

function PriorityBadge({ priority }: { priority: ReviewPriority }) {
  return <span className={`priority priority--${priority}`}>{priority} priority</span>
}

function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`review-status review-status--${status}`}>{REVIEW_STATUS_LABELS[status]}</span>
}

function TranscriptEditor({
  side,
  transcript,
  maxChars,
  error,
  fileName,
  onChange,
  onUpload,
}: {
  side: 'a' | 'b'
  transcript: TranscriptInput
  maxChars: number
  error: string
  fileName: string
  onChange: (value: TranscriptInput) => void
  onUpload: (file: File) => void
}) {
  const title = side === 'a' ? 'Transcript A' : 'Transcript B'
  const inputId = `transcript-${side}-content`
  return (
    <article className="transcript-input-card">
      <header className="transcript-input-header">
        <span className={`transcript-side transcript-side--${side}`}>{side.toUpperCase()}</span>
        <div>
          <strong>{title}</strong>
          <span>Original source text</span>
        </div>
        <label className="upload-button" htmlFor={`transcript-${side}-file`}>
          <Icon name="upload" />
          <span>Upload TXT</span>
        </label>
        <input
          id={`transcript-${side}-file`}
          className="file-input"
          type="file"
          accept=".txt,text/plain"
          aria-label={`Upload ${title} as a plain text file`}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            if (file) onUpload(file)
            event.currentTarget.value = ''
          }}
        />
      </header>
      <label className="field-label" htmlFor={`transcript-${side}-label`}>Transcript label</label>
      <input
        id={`transcript-${side}-label`}
        className="text-input transcript-label-input"
        value={transcript.label}
        maxLength={100}
        onChange={(event) => onChange({ ...transcript, label: event.target.value })}
      />
      <label className="field-label" htmlFor={inputId}>Transcript text</label>
      <textarea
        id={inputId}
        className={`transcript-textarea ${error ? 'transcript-textarea--error' : ''}`}
        value={transcript.content}
        maxLength={maxChars}
        onChange={(event) => onChange({ ...transcript, content: event.target.value })}
        placeholder="Paste transcript text here, or upload a .txt file."
        aria-describedby={`${inputId}-counter ${error ? `${inputId}-error` : ''}`}
        spellCheck={false}
      />
      <div className="transcript-input-footer">
        <span className={error ? 'field-error' : 'field-hint'} id={error ? `${inputId}-error` : undefined}>
          {error || fileName || 'Plain text only. Source text is not stored after analysis.'}
        </span>
        <span id={`${inputId}-counter`} className="character-count">
          {transcript.content.length.toLocaleString()} / {maxChars.toLocaleString()}
        </span>
      </div>
    </article>
  )
}

function HighlightedTranscript({
  title,
  label,
  content,
  startOffset,
  endOffset,
  startLine,
  endLine,
  side,
}: {
  title: string
  label: string
  content: string
  startOffset: number
  endOffset: number
  startLine: number
  endLine: number
  side: 'a' | 'b'
}) {
  const start = Math.max(0, Math.min(startOffset, content.length))
  const end = Math.max(start, Math.min(endOffset, content.length))
  return (
    <article className="source-transcript-card">
      <header>
        <span className={`transcript-side transcript-side--${side}`}>{side.toUpperCase()}</span>
        <div><strong>{label}</strong><span>{title}</span></div>
        <span className="source-location">Lines {startLine}–{endLine} · generated</span>
      </header>
      <pre className="source-transcript-text">
        {content.slice(0, start)}
        <mark>{content.slice(start, end)}</mark>
        {content.slice(end)}
      </pre>
    </article>
  )
}

function FindingDetail({
  finding,
  onReview,
  onShowEvidence,
}: {
  finding: Finding
  onReview: (status: ReviewStatus, note: string) => Promise<void>
  onShowEvidence: () => void
}) {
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

      <div className="evidence-heading">
        <h4>Supporting testimony</h4>
        <button type="button" className="text-button" onClick={onShowEvidence}>
          Compare in transcripts <Icon name="arrow" />
        </button>
      </div>
      <div className="evidence-quote-grid">
        {[finding.quote_a, finding.quote_b].map((quote, index) => (
          <blockquote className="evidence-quote" key={`${quote.transcript_id}-${index}`}>
            <div className="quote-label">
              <span className={`quote-letter quote-letter--${index === 0 ? 'a' : 'b'}`}>
                {index === 0 ? 'A' : 'B'}
              </span>
              <div>
                <strong>{quote.transcript_label}</strong>
                <span>Lines {quote.start_line}–{quote.end_line} · generated reference</span>
              </div>
            </div>
            <p>“{quote.exact_quote}”</p>
          </blockquote>
        ))}
      </div>

      <section className="explanation-block">
        <h4>Why this was identified</h4>
        <p>{finding.explanation}</p>
        <p className="classification-rationale">{finding.classification_rationale}</p>
      </section>

      <section className="confidence-block">
        <div className="confidence-title">
          <div>
            <span>REVIEW-PRIORITY SCORE</span>
            <strong>{finding.confidence.score}<small>/100</small></strong>
          </div>
          <PriorityBadge priority={finding.confidence.priority} />
        </div>
        <p>{finding.confidence.explanation}</p>
        <div className="score-breakdown" aria-label="Confidence scoring breakdown">
          {Object.entries(finding.confidence.components).map(([name, value]) => (
            <div key={name}>
              <span>{name.replaceAll('_', ' ')}</span>
              <strong>{value.toFixed(2)}</strong>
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
          <button type="button" className="button button--secondary" onClick={saveNotes} disabled={busy}>
            Save notes
          </button>
          <button type="button" className="button button--quiet" onClick={() => saveReview('flagged')} disabled={busy}>
            Flag for investigation
          </button>
          <button type="button" className="button button--quiet-danger" onClick={() => saveReview('rejected')} disabled={busy}>
            Reject
          </button>
          <button type="button" className="button button--primary" onClick={() => saveReview('confirmed')} disabled={busy}>
            <Icon name="check" /> {busy ? 'Saving…' : 'Confirm finding'}
          </button>
        </div>
        {finding.review_status !== 'pending' ? (
          <button type="button" className="reopen-review" onClick={() => saveReview('pending')} disabled={busy}>
            Return to pending review
          </button>
        ) : null}
      </section>
      <p className="detail-disclaimer">Review status does not modify the original machine-generated finding.</p>
    </article>
  )
}

function App() {
  const [witnessName, setWitnessName] = useState('')
  const [transcriptA, setTranscriptA] = useState<TranscriptInput>({ label: 'Transcript A', content: '' })
  const [transcriptB, setTranscriptB] = useState<TranscriptInput>({ label: 'Transcript B', content: '' })
  const [fileNames, setFileNames] = useState({ a: '', b: '' })
  const [inputErrors, setInputErrors] = useState({ witness: '', a: '', b: '' })
  const [config, setConfig] = useState<ClientConfig | null>(null)
  const [serviceState, setServiceState] = useState<ServiceState>('connecting')
  const [serviceError, setServiceError] = useState('')
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [activeFindingId, setActiveFindingId] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FindingFilter>('all')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [notice, setNotice] = useState('')
  const [exportError, setExportError] = useState('')
  const maxChars = config?.max_transcript_chars ?? DEFAULT_MAX_CHARS

  useEffect(() => {
    let active = true
    Promise.all([api.getHealth(), api.getConfig()])
      .then(([, clientConfig]) => {
        if (!active) return
        setConfig(clientConfig)
        setServiceState('ready')
        setServiceError('')
      })
      .catch((error: unknown) => {
        if (!active) return
        setServiceState('unavailable')
        setServiceError(getErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [])

  const allFindings = analysis?.findings ?? EMPTY_FINDINGS
  const visibleFindings = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return allFindings.filter((finding) => {
      const matchesSearch =
        !query ||
        [
          finding.summary,
          finding.explanation,
          finding.classification_rationale,
          finding.quote_a.exact_quote,
          finding.quote_b.exact_quote,
          finding.finding_id,
        ]
          .join(' ')
          .toLocaleLowerCase()
          .includes(query)
      const matchesFilter =
        filter === 'all' ||
        finding.category === filter ||
        finding.priority === filter ||
        finding.review_status === filter
      return matchesSearch && matchesFilter
    })
  }, [allFindings, filter, search])

  const activeFinding =
    visibleFindings.find((finding) => finding.finding_id === activeFindingId) ??
    visibleFindings[0]
  function invalidateAnalysis() {
    setAnalysis(null)
    setActiveFindingId('')
    setNotice('')
    setExportError('')
  }

  function updateTranscript(
    side: 'a' | 'b',
    value: TranscriptInput,
  ) {
    if (side === 'a') setTranscriptA(value)
    else setTranscriptB(value)
    setFileNames((previous) => ({ ...previous, [side]: '' }))
    setInputErrors((current) => ({ ...current, [side]: '' }))
    invalidateAnalysis()
  }

  async function uploadTranscript(side: 'a' | 'b', file: File) {
    if (!file.name.toLocaleLowerCase().endsWith('.txt')) {
      setInputErrors((current) => ({
        ...current,
        [side]: 'Only plain text (.txt) files are supported.',
      }))
      return
    }
    if (file.size > maxChars * 4) {
      setInputErrors((current) => ({
        ...current,
        [side]: `This file is larger than the ${maxChars.toLocaleString()} character limit.`,
      }))
      return
    }
    try {
      const content = await file.text()
      if (content.length > maxChars) {
        setInputErrors((current) => ({
          ...current,
          [side]: `This file exceeds the ${maxChars.toLocaleString()} character limit.`,
        }))
        return
      }
      const current = side === 'a' ? transcriptA : transcriptB
      updateTranscript(side, { ...current, content })
      setFileNames((previous) => ({ ...previous, [side]: `Loaded ${file.name}` }))
      setInputErrors((previous) => ({ ...previous, [side]: '' }))
    } catch {
      setInputErrors((current) => ({
        ...current,
        [side]: 'This text file could not be read. Try another .txt file.',
      }))
    }
  }

  function validateBeforeSubmit(): AnalysisRequest | null {
    const errors = {
      witness: witnessName.trim() ? '' : 'Enter the witness name.',
      a: transcriptA.content.trim()
        ? transcriptA.content.length <= maxChars
          ? ''
          : `Maximum ${maxChars.toLocaleString()} characters.`
        : 'Enter or upload Transcript A.',
      b: transcriptB.content.trim()
        ? transcriptB.content.length <= maxChars
          ? ''
          : `Maximum ${maxChars.toLocaleString()} characters.`
        : 'Enter or upload Transcript B.',
    }
    if (!transcriptA.label.trim()) errors.a = 'Enter a label for Transcript A.'
    if (!transcriptB.label.trim()) errors.b = 'Enter a label for Transcript B.'
    if (transcriptA.label.trim().toLocaleLowerCase() === transcriptB.label.trim().toLocaleLowerCase()) {
      errors.b = 'Transcript labels must be distinct.'
    }
    setInputErrors(errors)
    if (errors.witness || errors.a || errors.b) return null
    return {
      witness_name: witnessName.trim(),
      transcript_a: transcriptA,
      transcript_b: transcriptB,
    }
  }

  async function runAnalysis() {
    const payload = validateBeforeSubmit()
    if (!payload) return
    setIsAnalyzing(true)
    setAnalysisError('')
    setNotice('')
    setAnalysis(null)
    try {
      await api.validate(payload)
      const result = await api.analyze(payload)
      setAnalysis(result)
      setActiveFindingId(result.findings[0]?.finding_id ?? '')
      setNotice('Analysis complete. Findings require independent human review.')
      document.getElementById('findings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (error) {
      setAnalysisError(getErrorMessage(error))
    } finally {
      setIsAnalyzing(false)
    }
  }

  function resetComparison() {
    setWitnessName('')
    setTranscriptA({ label: 'Transcript A', content: '' })
    setTranscriptB({ label: 'Transcript B', content: '' })
    setFileNames({ a: '', b: '' })
    setInputErrors({ witness: '', a: '', b: '' })
    setAnalysis(null)
    setActiveFindingId('')
    setSearch('')
    setFilter('all')
    setAnalysisError('')
    setNotice('')
    setExportError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function updateReview(
    findingId: string,
    status: ReviewStatus,
    reviewerNote: string,
  ) {
    if (!analysis) return
    const updated = await api.updateReview(
      analysis.analysis_id,
      findingId,
      status,
      reviewerNote,
    )
    setAnalysis((current) => {
      if (!current) return current
      const findings = current.findings.map((finding) =>
        finding.finding_id === findingId
          ? {
              ...finding,
              review_status: updated.review_status,
              reviewer_note: updated.reviewer_note,
            }
          : finding,
      )
      return {
        ...current,
        findings,
        counts: {
          ...current.counts,
          requiring_review: findings.filter(
            (finding) => finding.review_status === 'pending',
          ).length,
        },
      }
    })
    setNotice(`Review status saved: ${REVIEW_STATUS_LABELS[updated.review_status]}.`)
  }

  async function exportResult(format: ExportFormat) {
    if (!analysis) return
    setExportError('')
    try {
      await downloadExport(analysis.analysis_id, format)
      setNotice(`${format.toUpperCase()} report downloaded.`)
    } catch (error) {
      setExportError(getErrorMessage(error))
    }
  }

  function scrollToEvidence() {
    document.getElementById('evidence')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="verity-app">
      <aside className="sidebar">
        <a className="brand" href="#top" aria-label="Verity home">
          <span className="brand-mark"><Icon name="shield" /></span>
          <span className="brand-copy">
            <strong>VERITY</strong>
            <span>DEPOSITION INTELLIGENCE</span>
          </span>
        </a>
        <div className="sidebar-product">
          <span className="sidebar-product-kicker">LEGAL REVIEW WORKSPACE</span>
          <span>Deposition Intelligence<br />&amp; Contradiction Review</span>
        </div>
        <nav className="side-nav" aria-label="Workspace sections">
          <a className="nav-link nav-link--active" href="#compare" aria-label="New comparison" aria-current="page">
            <Icon name="file" /><span>New comparison</span>
          </a>
          <a className={`nav-link ${analysis ? '' : 'nav-link--disabled'}`} href={analysis ? '#findings' : '#compare'} aria-label="Findings" aria-disabled={!analysis}>
            <Icon name="gavel" /><span>Findings</span>
            {analysis ? <span className="nav-count">{analysis.findings.length}</span> : null}
          </a>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <Icon name="shield" />
            <div>
              <strong>No transcript storage</strong>
              <span>Source text is processed for analysis and not persisted by this app.</span>
            </div>
          </div>
          <div className="sidebar-disclaimer">
            Investigative assistance only. Attorney review remains essential.
          </div>
        </div>
      </aside>

      <main className="main-content" id="top">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Verity</span><Icon name="chevron" /><strong>Deposition review</strong>
          </div>
          <div className="topbar-right">
            <span className={`service-indicator service-indicator--${serviceState}`}>
              <span />
              {serviceState === 'ready' ? 'Analysis service ready' : serviceState === 'connecting' ? 'Connecting…' : 'Service unavailable'}
            </span>
            <a className="topbar-link" href="#privacy">Privacy &amp; use</a>
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading" id="compare">
            <div>
              <div className="eyebrow"><span /> DEPOSITION INTELLIGENCE</div>
              <h1>Compare testimony</h1>
              <p>Review two depositions from the same witness for evidence-backed factual tensions.</p>
            </div>
            <button type="button" className="button button--secondary reset-button" onClick={resetComparison} disabled={isAnalyzing}>
              <Icon name="rotate" /> Reset comparison
            </button>
          </section>

          {serviceState === 'unavailable' ? (
            <div className="status-banner status-banner--error" role="alert">
              <Icon name="circle-alert" />
              <div><strong>Unable to connect to the Verity service</strong><span>{serviceError}</span></div>
              <button type="button" onClick={() => window.location.reload()}>Retry</button>
            </div>
          ) : null}

          {config && !config.analysis_available ? (
            <div className="status-banner status-banner--warning" role="status">
              <Icon name="key-round" />
              <div>
                <strong>Analysis requires server configuration</strong>
                <span>Add a valid ANTHROPIC_API_KEY to <code>backend/.env</code>. The key is used only by the backend.</span>
              </div>
            </div>
          ) : null}

          <section className="form-section" aria-labelledby="matter-heading">
            <div className="section-heading">
              <div>
                <span className="section-kicker">01 · MATTER DETAILS</span>
                <h2 id="matter-heading">Identify the witness</h2>
                <p>Confirm both transcripts belong to this witness before analysis.</p>
              </div>
            </div>
            <div className="witness-field">
              <label className="field-label" htmlFor="witness-name">Witness name</label>
              <input
                id="witness-name"
                className={`text-input ${inputErrors.witness ? 'text-input--error' : ''}`}
                value={witnessName}
                maxLength={160}
                onChange={(event) => {
                  setWitnessName(event.target.value)
                  setInputErrors((current) => ({ ...current, witness: '' }))
                  invalidateAnalysis()
                }}
                placeholder="Enter the witness’s name"
                aria-describedby={inputErrors.witness ? 'witness-name-error' : undefined}
              />
              {inputErrors.witness ? <span className="field-error" id="witness-name-error">{inputErrors.witness}</span> : null}
            </div>
          </section>

          <section className="form-section" aria-labelledby="transcripts-heading">
            <div className="section-heading section-heading--transcripts">
              <div>
                <span className="section-kicker">02 · SOURCE MATERIAL</span>
                <h2 id="transcripts-heading">Add deposition transcripts</h2>
                <p>Paste testimony or upload a plain-text file. Only .txt files are supported.</p>
              </div>
              <span className="max-size-note">Up to {maxChars.toLocaleString()} characters per transcript</span>
            </div>
            <div className="transcript-input-grid">
              <TranscriptEditor
                side="a"
                transcript={transcriptA}
                maxChars={maxChars}
                error={inputErrors.a}
                fileName={fileNames.a}
                onChange={(value) => updateTranscript('a', value)}
                onUpload={(file) => uploadTranscript('a', file)}
              />
              <TranscriptEditor
                side="b"
                transcript={transcriptB}
                maxChars={maxChars}
                error={inputErrors.b}
                fileName={fileNames.b}
                onChange={(value) => updateTranscript('b', value)}
                onUpload={(file) => uploadTranscript('b', file)}
              />
            </div>
            <div className="analysis-actions">
              <div className="analysis-safety-note">
                <Icon name="shield" />
                <span>Transcript text is not written to disk, browser storage, or application logs.</span>
              </div>
              <button
                type="button"
                className="button button--primary analyze-button"
                onClick={runAnalysis}
                disabled={isAnalyzing || (config !== null && !config.analysis_available)}
              >
                {isAnalyzing ? <span className="spinner" /> : <Icon name="spark" />}
                {isAnalyzing ? 'Analyzing testimony…' : 'Analyze transcripts'}
                {!isAnalyzing ? <Icon name="arrow" /> : null}
              </button>
            </div>
          </section>

          {analysisError ? (
            <div className="status-banner status-banner--error" role="alert">
              <Icon name="circle-alert" />
              <div><strong>Analysis could not be completed</strong><span>{analysisError}</span></div>
            </div>
          ) : null}
          {notice ? <div className="status-banner status-banner--success" role="status"><Icon name="circle-check" /><span>{notice}</span></div> : null}

          {isAnalyzing ? (
            <section className="analysis-progress" role="status" aria-live="polite">
              <span className="spinner spinner--large" />
              <div>
                <strong>Reviewing the supplied testimony</strong>
                <span>Validating quotations, comparing structured claims, and calculating independent review-priority scores.</span>
              </div>
            </section>
          ) : null}

          {analysis ? (
            <section className="results-section" id="findings" aria-labelledby="results-heading">
              <div className="results-title-row">
                <div>
                  <span className="section-kicker">03 · REVIEW RESULTS</span>
                  <h2 id="results-heading">Analysis findings</h2>
                  <p>{analysis.witness_name} · {analysis.transcript_a_label} compared with {analysis.transcript_b_label}</p>
                  <span className="analysis-date">Analyzed {formatDate(analysis.created_at)} · Engine {analysis.engine_version}</span>
                </div>
                <div className="export-actions" aria-label="Export report">
                  <button type="button" className="button button--secondary" onClick={() => exportResult('pdf')}><Icon name="download" /> PDF</button>
                  <button type="button" className="button button--secondary" onClick={() => exportResult('csv')}><Icon name="download" /> CSV</button>
                  <button type="button" className="button button--secondary" onClick={() => exportResult('json')}><Icon name="download" /> JSON</button>
                </div>
              </div>
              {exportError ? <p className="field-error" role="alert">{exportError}</p> : null}

              <div className="metrics-grid" aria-label="Analysis totals">
                <article className="metric-card"><span className="metric-icon metric-icon--direct"><Icon name="gavel" /></span><div><span>Direct contradictions</span><strong>{analysis.counts.direct}</strong></div></article>
                <article className="metric-card"><span className="metric-icon metric-icon--inferential"><Icon name="activity" /></span><div><span>Inferential tensions</span><strong>{analysis.counts.inferential}</strong></div></article>
                <article className="metric-card"><span className="metric-icon metric-icon--review"><Icon name="users" /></span><div><span>Require human review</span><strong>{analysis.counts.requiring_review}</strong></div></article>
                <article className="metric-card"><span className="metric-icon metric-icon--filtered"><Icon name="shield" /></span><div><span>Filtered pairings</span><strong>{analysis.counts.filtered_non_contradictions}</strong></div></article>
              </div>

              {analysis.limitations.length > 0 ? (
                <div className="limitations-banner"><Icon name="info" /><div>{analysis.limitations.map((limitation) => <p key={limitation}>{limitation}</p>)}</div></div>
              ) : null}

              <div className="result-toolbar">
                <label className="search-field">
                  <Icon name="search" />
                  <span className="sr-only">Search findings</span>
                  <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search quotations, findings, or explanations" />
                </label>
                <label className="filter-field">
                  <Icon name="filter" />
                  <span className="sr-only">Filter findings</span>
                  <select
                    value={filter}
                    onChange={(event) => setFilter(isFindingFilter(event.target.value) ? event.target.value : 'all')}
                  >
                    <option value="all">All findings</option>
                    <option value="direct">Direct contradictions</option>
                    <option value="inferential">Inferential tensions</option>
                    <option value="high">High review priority</option>
                    <option value="medium">Medium review priority</option>
                    <option value="low">Low review priority</option>
                    <option value="pending">Pending review</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="rejected">Rejected</option>
                    <option value="flagged">Flagged</option>
                  </select>
                </label>
              </div>

              <div className="findings-layout">
                <div className="finding-list" aria-label="Contradiction findings">
                  <div className="finding-list-heading">
                    <strong>Findings</strong><span>{visibleFindings.length} shown · {allFindings.length} total</span>
                  </div>
                  {visibleFindings.map((finding) => (
                    <button
                      type="button"
                      key={finding.finding_id}
                      className={`finding-row ${activeFinding?.finding_id === finding.finding_id ? 'finding-row--active' : ''}`}
                      onClick={() => setActiveFindingId(finding.finding_id)}
                      aria-pressed={activeFinding?.finding_id === finding.finding_id}
                    >
                      <span className="finding-row-heading">
                        <span>ID {finding.finding_id.slice(0, 8).toUpperCase()}</span>
                        <ReviewStatusBadge status={finding.review_status} />
                      </span>
                      <strong>{finding.summary}</strong>
                      <span className="finding-row-badges">
                        <FindingTypeBadge category={finding.category} />
                        <PriorityBadge priority={finding.priority} />
                      </span>
                    </button>
                  ))}
                  {visibleFindings.length === 0 ? (
                    <div className="findings-empty">
                      <Icon name={allFindings.length ? 'search' : 'shield'} />
                      <strong>{allFindings.length ? 'No findings match these filters' : 'No contradictions identified'}</strong>
                      <span>
                        {allFindings.length
                          ? 'Try another search or choose a different filter.'
                          : 'No candidate pair passed the evidence and classification rules. This does not prove that the transcripts are consistent.'}
                      </span>
                      {allFindings.length ? <button className="text-button" type="button" onClick={() => { setSearch(''); setFilter('all') }}>Clear filters</button> : null}
                    </div>
                  ) : null}
                </div>

                {activeFinding && analysis ? (
                  <FindingDetail
                    key={activeFinding.finding_id}
                    finding={activeFinding}
                    onReview={(status, note) => updateReview(activeFinding.finding_id, status, note)}
                    onShowEvidence={scrollToEvidence}
                  />
                ) : (
                  <div className="detail-empty">
                    <Icon name="file" />
                    <strong>Select a finding to inspect its evidence</strong>
                    <span>Only verified transcript quotations are presented as supporting evidence.</span>
                  </div>
                )}
              </div>

              {activeFinding ? (
                <section className="source-section" id="evidence" aria-labelledby="source-heading">
                  <div className="section-heading">
                    <div><span className="section-kicker">04 · SOURCE CONTEXT</span><h2 id="source-heading">Evidence in context</h2><p>The highlighted text is the exact verified quote used by the finding.</p></div>
                    <span className="source-location-note"><Icon name="info" /> Line numbers are generated from the supplied text.</span>
                  </div>
                  <div className="source-transcript-grid">
                    <HighlightedTranscript
                      title="Transcript A"
                      label={transcriptA.label}
                      content={transcriptA.content}
                      startOffset={activeFinding.quote_a.start_offset}
                      endOffset={activeFinding.quote_a.end_offset}
                      startLine={activeFinding.quote_a.start_line}
                      endLine={activeFinding.quote_a.end_line}
                      side="a"
                    />
                    <HighlightedTranscript
                      title="Transcript B"
                      label={transcriptB.label}
                      content={transcriptB.content}
                      startOffset={activeFinding.quote_b.start_offset}
                      endOffset={activeFinding.quote_b.end_offset}
                      startLine={activeFinding.quote_b.start_line}
                      endLine={activeFinding.quote_b.end_line}
                      side="b"
                    />
                  </div>
                </section>
              ) : null}
              <p className="legal-disclaimer">{analysis.legal_use_disclaimer}</p>
            </section>
          ) : null}

          <footer className="page-footer" id="privacy">
            <span><Icon name="shield" /> VERITY · Deposition Intelligence &amp; Contradiction Review</span>
            <span>Machine-generated leads are not legal conclusions or credibility determinations.</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
