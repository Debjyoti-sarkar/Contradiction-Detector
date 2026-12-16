import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnalysisSkeleton } from './components/AnalysisSkeleton'
import { FindingTypeBadge, PriorityBadge, ReviewStatusBadge } from './components/Badges'
import { FindingDetail } from './components/FindingDetail'
import { Icon, type IconName } from './components/Icon'
import { SamplePresets, type SamplePreset } from './components/SamplePresets'
import { SourceTranscript } from './components/SourceTranscript'
import { ToastViewport, type Toast, type ToastTone } from './components/Toasts'
import { TranscriptEditor } from './components/TranscriptEditor'
import { REVIEW_STATUS_LABELS, formatDate, getErrorMessage, shortId } from './lib/format'
import { api, downloadExport } from './services/api'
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
type Theme = 'dark' | 'light'
type Side = 'a' | 'b'
type FindingFilter = 'all' | FindingCategory | ReviewPriority | ReviewStatus

const DEFAULT_MAX_CHARS = 100_000
const EMPTY_FINDINGS: Finding[] = []
const THEME_KEY = 'verity-theme'
const FILTER_VALUES: readonly FindingFilter[] = [
  'all', 'direct', 'inferential', 'high', 'medium', 'low', 'pending', 'confirmed', 'rejected', 'flagged',
]
const EMPTY_TRANSCRIPT_A: TranscriptInput = { label: 'Transcript A', content: '' }
const EMPTY_TRANSCRIPT_B: TranscriptInput = { label: 'Transcript B', content: '' }

function isFindingFilter(value: string): value is FindingFilter {
  return (FILTER_VALUES as readonly string[]).includes(value)
}

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

function MetricCard({ icon, label, value, tone }: { icon: IconName; label: string; value: number; tone: string }) {
  return (
    <article className={`metric metric--${tone}`}>
      <span className="metric-icon"><Icon name={icon} /></span>
      <div>
        <span className="metric-label">{label}</span>
        <strong className="metric-value mono" data-testid={`metric-${tone}`}>{value}</strong>
      </div>
    </article>
  )
}

function App() {
  const [witnessName, setWitnessName] = useState('')
  const [transcriptA, setTranscriptA] = useState<TranscriptInput>(EMPTY_TRANSCRIPT_A)
  const [transcriptB, setTranscriptB] = useState<TranscriptInput>(EMPTY_TRANSCRIPT_B)
  const [fileNames, setFileNames] = useState({ a: '', b: '' })
  const [inputErrors, setInputErrors] = useState({ witness: '', a: '', b: '' })
  const [config, setConfig] = useState<ClientConfig | null>(null)
  const [serviceState, setServiceState] = useState<ServiceState>('connecting')
  const [serviceError, setServiceError] = useState('')
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [activeFindingId, setActiveFindingId] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FindingFilter>('all')
  const [sortDescending, setSortDescending] = useState(true)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const pendingScroll = useRef(false)
  const maxChars = config?.max_transcript_chars ?? DEFAULT_MAX_CHARS

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback((tone: ToastTone, title: string, message?: string) => {
    const id = ++toastId.current
    setToasts((current) => [...current.slice(-3), { id, tone, title, message }])
    window.setTimeout(() => dismissToast(id), tone === 'error' ? 7000 : 4000)
  }, [dismissToast])

  // --- service health ---------------------------------------------------
  const connect = useCallback(async () => {
    setServiceState('connecting')
    try {
      const [, clientConfig] = await Promise.all([api.getHealth(), api.getConfig()])
      setConfig(clientConfig)
      setServiceState('ready')
      setServiceError('')
    } catch (error) {
      setServiceState('unavailable')
      setServiceError(getErrorMessage(error))
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([api.getHealth(), api.getConfig()])
      .then(([, clientConfig]) => {
        if (!active) return
        setConfig(clientConfig)
        setServiceState('ready')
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

  // --- theme ------------------------------------------------------------
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0e17' : '#f5f7fb')
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage may be unavailable (private mode); theme still applies.
    }
  }, [theme])

  // --- derived findings -------------------------------------------------
  const allFindings = analysis?.findings ?? EMPTY_FINDINGS
  const visibleFindings = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return allFindings
      .filter((finding) => {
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
      .sort((left, right) =>
        sortDescending
          ? right.confidence.score - left.confidence.score
          : left.confidence.score - right.confidence.score,
      )
  }, [allFindings, filter, search, sortDescending])

  const activeFinding =
    visibleFindings.find((finding) => finding.finding_id === activeFindingId) ?? visibleFindings[0]
  const reviewedCount = allFindings.filter((finding) => finding.review_status !== 'pending').length
  const reviewProgress = allFindings.length ? Math.round((reviewedCount / allFindings.length) * 100) : 0

  // Scroll to results only after React has rendered them.
  useEffect(() => {
    if (analysis && pendingScroll.current) {
      pendingScroll.current = false
      document.getElementById('findings')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [analysis])

  // --- keyboard shortcuts ----------------------------------------------
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if (typing || event.metaKey || event.ctrlKey || event.altKey || !analysis) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if ((event.key === 'j' || event.key === 'k') && visibleFindings.length) {
        event.preventDefault()
        const index = visibleFindings.findIndex((finding) => finding.finding_id === activeFinding?.finding_id)
        const next = event.key === 'j' ? Math.min(index + 1, visibleFindings.length - 1) : Math.max(index - 1, 0)
        setActiveFindingId(visibleFindings[next].finding_id)
        document.getElementById(`finding-row-${visibleFindings[next].finding_id}`)?.scrollIntoView({ block: 'nearest' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [analysis, visibleFindings, activeFinding])

  // --- input handling ---------------------------------------------------
  function invalidateAnalysis() {
    setAnalysis(null)
    setActiveFindingId('')
    setAnalysisError('')
  }

  function updateTranscript(side: Side, value: TranscriptInput) {
    if (side === 'a') setTranscriptA(value)
    else setTranscriptB(value)
    setFileNames((previous) => ({ ...previous, [side]: '' }))
    setInputErrors((current) => ({ ...current, [side]: '' }))
    invalidateAnalysis()
  }

  async function uploadTranscript(side: Side, file: File) {
    const setError = (message: string) => setInputErrors((current) => ({ ...current, [side]: message }))
    if (!file.name.toLocaleLowerCase().endsWith('.txt')) {
      setError('Only plain text (.txt) files are supported.')
      return
    }
    if (file.size > maxChars * 4) {
      setError(`This file is larger than the ${maxChars.toLocaleString()} character limit.`)
      return
    }
    try {
      const content = (await file.text()).replace(/\r\n?/g, '\n')
      if (content.length > maxChars) {
        setError(`This file exceeds the ${maxChars.toLocaleString()} character limit.`)
        return
      }
      const current = side === 'a' ? transcriptA : transcriptB
      updateTranscript(side, { ...current, content })
      setFileNames((previous) => ({ ...previous, [side]: `Loaded ${file.name}` }))
    } catch {
      setError('This text file could not be read. Try another .txt file.')
    }
  }

  function validateBeforeSubmit(): AnalysisRequest | null {
    const checkContent = (t: TranscriptInput, name: string) =>
      !t.content.trim()
        ? `Enter or upload ${name}.`
        : t.content.length > maxChars
          ? `Maximum ${maxChars.toLocaleString()} characters.`
          : ''
    const errors = {
      witness: witnessName.trim() ? '' : 'Enter the witness name.',
      a: checkContent(transcriptA, 'Transcript A'),
      b: checkContent(transcriptB, 'Transcript B'),
    }
    if (!transcriptA.label.trim()) errors.a = 'Enter a label for Transcript A.'
    if (!transcriptB.label.trim()) errors.b = 'Enter a label for Transcript B.'
    else if (transcriptA.label.trim().toLocaleLowerCase() === transcriptB.label.trim().toLocaleLowerCase()) {
      errors.b = 'Transcript labels must be distinct.'
    }
    setInputErrors(errors)
    if (errors.witness || errors.a || errors.b) {
      const firstInvalid = errors.witness ? 'witness-name' : errors.a ? 'transcript-a-content' : 'transcript-b-content'
      document.getElementById(firstInvalid)?.focus()
      return null
    }
    return {
      witness_name: witnessName.trim(),
      transcript_a: { label: transcriptA.label.trim(), content: transcriptA.content },
      transcript_b: { label: transcriptB.label.trim(), content: transcriptB.content },
    }
  }

  async function runAnalysis() {
    const payload = validateBeforeSubmit()
    if (!payload) return
    setIsAnalyzing(true)
    setAnalysisError('')
    setAnalysis(null)
    setSearch('')
    setFilter('all')
    try {
      await api.validate(payload)
      const result = await api.analyze(payload)
      pendingScroll.current = true
      setAnalysis(result)
      setActiveFindingId(result.findings[0]?.finding_id ?? '')
      notify(
        'success',
        'Analysis complete',
        result.findings.length
          ? `${result.findings.length} finding${result.findings.length === 1 ? '' : 's'} ready for human review.`
          : 'No contradictions passed the evidence rules.',
      )
    } catch (error) {
      setAnalysisError(getErrorMessage(error))
    } finally {
      setIsAnalyzing(false)
    }
  }

  function resetComparison() {
    setWitnessName('')
    setTranscriptA(EMPTY_TRANSCRIPT_A)
    setTranscriptB(EMPTY_TRANSCRIPT_B)
    setFileNames({ a: '', b: '' })
    setInputErrors({ witness: '', a: '', b: '' })
    setSearch('')
    setFilter('all')
    setSortDescending(true)
    invalidateAnalysis()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function applyPreset(preset: SamplePreset) {
    setWitnessName(preset.witnessName)
    setTranscriptA(preset.transcriptA)
    setTranscriptB(preset.transcriptB)
    setFileNames({ a: '', b: '' })
    setInputErrors({ witness: '', a: '', b: '' })
    setSearch('')
    setFilter('all')
    invalidateAnalysis()
  }

  async function updateReview(findingId: string, status: ReviewStatus, reviewerNote: string) {
    if (!analysis) return
    const updated = await api.updateReview(analysis.analysis_id, findingId, status, reviewerNote)
    setAnalysis((current) => {
      if (!current || current.analysis_id !== updated.analysis_id) return current
      const findings = current.findings.map((finding) =>
        finding.finding_id === findingId
          ? { ...finding, review_status: updated.review_status, reviewer_note: updated.reviewer_note }
          : finding,
      )
      return {
        ...current,
        findings,
        counts: {
          ...current.counts,
          requiring_review: findings.filter((finding) => finding.review_status === 'pending').length,
        },
      }
    })
    notify('success', `Marked as ${REVIEW_STATUS_LABELS[updated.review_status].toLowerCase()}`)
  }

  async function exportResult(format: ExportFormat) {
    if (!analysis) return
    setExporting(format)
    try {
      await downloadExport(analysis.analysis_id, format)
      notify('success', `${format.toUpperCase()} report downloaded`)
    } catch (error) {
      notify('error', 'Export failed', getErrorMessage(error))
    } finally {
      setExporting(null)
    }
  }

  const analysisDisabled = isAnalyzing || serviceState !== 'ready' || (config !== null && !config.analysis_available)
  const hasInput = Boolean(transcriptA.content.trim() || transcriptB.content.trim())

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Workspace">
        <a className="brand" href="#top" aria-label="Verity home">
          <span className="brand-mark"><Icon name="scale" /></span>
          <span className="brand-copy">
            <strong>Verity</strong>
            <span>Deposition intelligence</span>
          </span>
        </a>
        <nav className="side-nav" aria-label="Workspace sections">
          <a className="nav-link nav-link--active" href="#compare">
            <Icon name="file" /><span>New comparison</span>
          </a>
          <a className={`nav-link ${analysis ? '' : 'nav-link--disabled'}`} href={analysis ? '#findings' : '#compare'} aria-disabled={!analysis}>
            <Icon name="gavel" /><span>Findings</span>
            {analysis ? <span className="nav-count mono">{analysis.findings.length}</span> : null}
          </a>
          <a className={`nav-link ${analysis && activeFinding ? '' : 'nav-link--disabled'}`} href={analysis && activeFinding ? '#evidence' : '#compare'} aria-disabled={!(analysis && activeFinding)}>
            <Icon name="search" /><span>Evidence</span>
          </a>
        </nav>
        {analysis && allFindings.length ? (
          <div className="sidebar-progress">
            <div className="sidebar-progress-head">
              <span>Review progress</span>
              <strong className="mono">{reviewedCount}/{allFindings.length}</strong>
            </div>
            <div className="progress-bar"><span style={{ width: `${reviewProgress}%` }} /></div>
          </div>
        ) : null}
        <div className="sidebar-bottom">
          <div className="privacy-card">
            <Icon name="shield" />
            <div>
              <strong>No transcript storage</strong>
              <span>Text is processed in memory and never written to disk, logs or browser storage.</span>
            </div>
          </div>
          <div className="shortcut-hint">
            <Icon name="keyboard" />
            <span><kbd>/</kbd> search · <kbd>j</kbd>/<kbd>k</kbd> navigate</span>
          </div>
        </div>
      </aside>

      <main className="main" id="top">
        <header className="topbar">
          <div className="topbar-context">
            <span className="breadcrumb">Verity <Icon name="chevron" /> <strong>Deposition review</strong></span>
            <span className="witness-pill" aria-label="Active witness">
              <Icon name="users" />
              <span>{witnessName.trim() || 'New matter'}</span>
              {analysis ? <span className="witness-pill-sub">{analysis.transcript_a_label} ↔ {analysis.transcript_b_label}</span> : null}
            </span>
          </div>
          <div className="topbar-actions">
            <span className={`service service--${serviceState}`} data-testid="service-status">
              <span className="service-dot" aria-hidden="true" />
              {serviceState === 'ready' ? 'Engine online' : serviceState === 'connecting' ? 'Connecting…' : 'Offline'}
            </span>
            <button
              type="button"
              className="icon-button"
              onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="theme-toggle"
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </header>

        <div className="page">
          <section className="hero" id="compare" aria-labelledby="page-title">
            <div>
              <span className="eyebrow"><span className="eyebrow-dot" /> Contradiction review workspace</span>
              <h1 id="page-title">Compare testimony. <span className="gradient-text">Surface what changed.</span></h1>
              <p>Two depositions from the same witness, analyzed for quote-verified direct and inferential inconsistencies — prioritized for attorney review.</p>
            </div>
            <button type="button" className="button button--ghost" onClick={resetComparison} disabled={isAnalyzing || (!hasInput && !witnessName && !analysis)}>
              <Icon name="rotate" /> Reset
            </button>
          </section>

          {serviceState === 'unavailable' ? (
            <div className="callout callout--danger" role="alert">
              <Icon name="circle-alert" />
              <div><strong>Unable to reach the Verity service</strong><span>{serviceError}</span></div>
              <button type="button" className="button button--ghost button--sm" onClick={connect}>Retry</button>
            </div>
          ) : null}

          {config && !config.analysis_available ? (
            <div className="callout callout--warning" role="status">
              <Icon name="key-round" />
              <div>
                <strong>Analysis requires server configuration</strong>
                <span>Add a valid <code>ANTHROPIC_API_KEY</code> to <code>backend/.env</code> and restart. The key is only used by the backend.</span>
              </div>
            </div>
          ) : null}

          <section className="panel glass" aria-labelledby="matter-heading">
            <div className="panel-head">
              <span className="step-num mono">01</span>
              <div>
                <h2 id="matter-heading">Witness</h2>
                <p>Confirm both transcripts belong to this witness.</p>
              </div>
            </div>
            <div className="field witness-field">
              <label className="field-label" htmlFor="witness-name">Witness name</label>
              <input
                id="witness-name"
                className={`text-input text-input--lg ${inputErrors.witness ? 'text-input--error' : ''}`}
                value={witnessName}
                maxLength={160}
                disabled={isAnalyzing}
                autoComplete="off"
                onChange={(event) => {
                  setWitnessName(event.target.value)
                  setInputErrors((current) => ({ ...current, witness: '' }))
                  invalidateAnalysis()
                }}
                placeholder="e.g. Jordan Lee"
                aria-invalid={Boolean(inputErrors.witness)}
                aria-describedby={inputErrors.witness ? 'witness-name-error' : undefined}
              />
              {inputErrors.witness ? (
                <span className="field-error" id="witness-name-error" role="alert"><Icon name="circle-alert" /> {inputErrors.witness}</span>
              ) : null}
            </div>
          </section>

          <section className="panel glass" aria-labelledby="transcripts-heading">
            <div className="panel-head">
              <span className="step-num mono">02</span>
              <div>
                <h2 id="transcripts-heading">Deposition transcripts</h2>
                <p>Paste testimony, upload, or drag a <code>.txt</code> file onto either editor.</p>
              </div>
              <span className="mono-chip">≤ {maxChars.toLocaleString()} chars each</span>
            </div>
            <div className="editor-grid">
              {(['a', 'b'] as const).map((side) => (
                <TranscriptEditor
                  key={side}
                  side={side}
                  transcript={side === 'a' ? transcriptA : transcriptB}
                  maxChars={maxChars}
                  error={inputErrors[side]}
                  fileName={fileNames[side]}
                  disabled={isAnalyzing}
                  onChange={(value) => updateTranscript(side, value)}
                  onUpload={(file) => uploadTranscript(side, file)}
                />
              ))}
            </div>
            {!analysis && !hasInput ? <SamplePresets disabled={isAnalyzing} onSelect={applyPreset} /> : null}
            <div className="analyze-bar">
              <span className="analyze-note"><Icon name="shield" /> Transcript text is sent only to the configured extraction provider.</span>
              <button
                type="button"
                className="button button--primary button--lg analyze-button"
                onClick={runAnalysis}
                disabled={analysisDisabled}
                aria-busy={isAnalyzing}
                data-testid="analyze-button"
              >
                {isAnalyzing ? <Icon name="loader" className="spin" /> : <Icon name="spark" />}
                {isAnalyzing ? 'Analyzing…' : 'Analyze transcripts'}
              </button>
            </div>
          </section>

          {analysisError ? (
            <div className="callout callout--danger" role="alert" data-testid="analysis-error">
              <Icon name="circle-alert" />
              <div><strong>Analysis could not be completed</strong><span>{analysisError}</span></div>
              <button type="button" className="button button--ghost button--sm" onClick={runAnalysis} disabled={analysisDisabled}>Try again</button>
            </div>
          ) : null}

          {isAnalyzing ? <AnalysisSkeleton /> : null}

          {analysis ? (
            <section className="results" id="findings" aria-labelledby="results-heading">
              <div className="results-head">
                <div>
                  <span className="step-num mono">03</span>
                  <h2 id="results-heading">Findings</h2>
                  <p>{analysis.witness_name} · {analysis.transcript_a_label} vs {analysis.transcript_b_label}</p>
                  <span className="meta mono">{formatDate(analysis.created_at)} · engine {analysis.engine_version} · {shortId(analysis.analysis_id)}</span>
                </div>
                <div className="export-group" role="group" aria-label="Export report">
                  {(['pdf', 'csv', 'json'] as const).map((format) => (
                    <button
                      key={format}
                      type="button"
                      className="button button--ghost button--sm"
                      onClick={() => exportResult(format)}
                      disabled={exporting !== null}
                      data-testid={`export-${format}`}
                    >
                      <Icon name={exporting === format ? 'loader' : 'download'} className={exporting === format ? 'spin' : undefined} />
                      {format.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="metrics" aria-label="Analysis totals">
                <MetricCard icon="gavel" label="Direct contradictions" value={analysis.counts.direct} tone="direct" />
                <MetricCard icon="activity" label="Inferential tensions" value={analysis.counts.inferential} tone="inferential" />
                <MetricCard icon="users" label="Awaiting review" value={analysis.counts.requiring_review} tone="review" />
                <MetricCard icon="shield" label="Filtered pairings" value={analysis.counts.filtered_non_contradictions} tone="filtered" />
              </div>

              {analysis.limitations.length > 0 ? (
                <div className="callout callout--info">
                  <Icon name="info" />
                  <div>{analysis.limitations.map((limitation) => <span key={limitation}>{limitation}</span>)}</div>
                </div>
              ) : null}

              <div className="toolbar glass">
                <label className="search">
                  <Icon name="search" />
                  <span className="sr-only">Search findings</span>
                  <input
                    ref={searchRef}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search quotes, summaries, explanations…"
                    data-testid="findings-search"
                  />
                  <kbd aria-hidden="true">/</kbd>
                </label>
                <div className="segmented" role="group" aria-label="Filter by classification">
                  {([
                    ['all', 'All', analysis.findings.length],
                    ['direct', 'Direct', analysis.counts.direct],
                    ['inferential', 'Inferential', analysis.counts.inferential],
                  ] as const).map(([value, label, count]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter === value}
                      className={filter === value ? 'segmented-active' : ''}
                      onClick={() => setFilter(value)}
                    >
                      {label} <span className="mono">{count}</span>
                    </button>
                  ))}
                </div>
                <label className="select">
                  <Icon name="filter" />
                  <span className="sr-only">Filter by priority or review status</span>
                  <select
                    value={filter}
                    onChange={(event) => setFilter(isFindingFilter(event.target.value) ? event.target.value : 'all')}
                    data-testid="findings-filter"
                  >
                    <option value="all">All findings</option>
                    <optgroup label="Classification">
                      <option value="direct">Direct contradictions</option>
                      <option value="inferential">Inferential tensions</option>
                    </optgroup>
                    <optgroup label="Priority">
                      <option value="high">High priority</option>
                      <option value="medium">Medium priority</option>
                      <option value="low">Low priority</option>
                    </optgroup>
                    <optgroup label="Review status">
                      <option value="pending">Pending review</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="rejected">Rejected</option>
                      <option value="flagged">Flagged</option>
                    </optgroup>
                  </select>
                </label>
                <button
                  type="button"
                  className="button button--ghost button--sm"
                  aria-label={`Sort by review-priority score, ${sortDescending ? 'highest first' : 'lowest first'}`}
                  onClick={() => setSortDescending((descending) => !descending)}
                >
                  <Icon name="sort" className={sortDescending ? undefined : 'flip'} />
                  {sortDescending ? 'Score ↓' : 'Score ↑'}
                </button>
              </div>

              <div className="findings-layout">
                <div className="finding-list" aria-label="Contradiction findings" data-testid="finding-list">
                  <div className="finding-list-head">
                    <strong>Results</strong>
                    <span className="mono">{visibleFindings.length} / {allFindings.length}</span>
                  </div>
                  {visibleFindings.map((finding) => {
                    const active = activeFinding?.finding_id === finding.finding_id
                    return (
                      <button
                        type="button"
                        id={`finding-row-${finding.finding_id}`}
                        key={finding.finding_id}
                        className={`finding-row finding-row--${finding.category} ${active ? 'finding-row--active' : ''}`}
                        onClick={() => setActiveFindingId(finding.finding_id)}
                        aria-pressed={active}
                      >
                        <span className="finding-row-top">
                          <span className="mono">{shortId(finding.finding_id)}</span>
                          <span className="finding-score mono">{finding.confidence.score}</span>
                        </span>
                        <strong>{finding.summary}</strong>
                        <span className="badge-row">
                          <FindingTypeBadge category={finding.category} />
                          <PriorityBadge priority={finding.priority} />
                          <ReviewStatusBadge status={finding.review_status} />
                        </span>
                      </button>
                    )
                  })}
                  {visibleFindings.length === 0 ? (
                    <div className="empty" data-testid="findings-empty">
                      <span className="empty-icon"><Icon name={allFindings.length ? 'search' : 'shield'} /></span>
                      <strong>{allFindings.length ? 'No findings match' : 'No contradictions identified'}</strong>
                      <span>
                        {allFindings.length
                          ? 'Try another search or filter.'
                          : 'No candidate pair passed the evidence and classification rules. This does not prove the transcripts are consistent.'}
                      </span>
                      {allFindings.length ? (
                        <button className="link-button" type="button" onClick={() => { setSearch(''); setFilter('all') }}>Clear filters</button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {activeFinding ? (
                  <FindingDetail
                    key={activeFinding.finding_id}
                    finding={activeFinding}
                    onReview={(status, note) => updateReview(activeFinding.finding_id, status, note)}
                    onShowEvidence={() => document.getElementById('evidence')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  />
                ) : (
                  <div className="detail glass empty">
                    <span className="empty-icon"><Icon name="file" /></span>
                    <strong>Select a finding to inspect its evidence</strong>
                    <span>Only verified transcript quotations are presented as evidence.</span>
                  </div>
                )}
              </div>

              {activeFinding ? (
                <section className="evidence" id="evidence" aria-labelledby="source-heading">
                  <div className="panel-head">
                    <span className="step-num mono">04</span>
                    <div>
                      <h2 id="source-heading">Evidence in context</h2>
                      <p>Highlighted text is the exact verified quote. Line numbers are generated from the supplied text.</p>
                    </div>
                  </div>
                  <div className="source-grid">
                    <SourceTranscript
                      side="a"
                      label={analysis.transcript_a_label}
                      content={transcriptA.content}
                      startOffset={activeFinding.quote_a.start_offset}
                      endOffset={activeFinding.quote_a.end_offset}
                      startLine={activeFinding.quote_a.start_line}
                      endLine={activeFinding.quote_a.end_line}
                    />
                    <SourceTranscript
                      side="b"
                      label={analysis.transcript_b_label}
                      content={transcriptB.content}
                      startOffset={activeFinding.quote_b.start_offset}
                      endOffset={activeFinding.quote_b.end_offset}
                      startLine={activeFinding.quote_b.start_line}
                      endLine={activeFinding.quote_b.end_line}
                    />
                  </div>
                </section>
              ) : null}
              <p className="disclaimer">{analysis.legal_use_disclaimer}</p>
            </section>
          ) : null}

          <footer className="footer" id="privacy">
            <span><Icon name="scale" /> Verity · Deposition Intelligence</span>
            <span>Machine-generated leads are not legal conclusions or credibility determinations.</span>
          </footer>
        </div>
      </main>
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default App
