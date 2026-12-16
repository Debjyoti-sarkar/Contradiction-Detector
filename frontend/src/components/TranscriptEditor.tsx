import { useState, type DragEvent } from 'react'
import type { TranscriptInput } from '../types/api'
import { Icon } from './Icon'

interface TranscriptEditorProps {
  side: 'a' | 'b'
  transcript: TranscriptInput
  maxChars: number
  error: string
  fileName: string
  disabled?: boolean
  onChange: (value: TranscriptInput) => void
  onUpload: (file: File) => void
}

export function TranscriptEditor({
  side,
  transcript,
  maxChars,
  error,
  fileName,
  disabled = false,
  onChange,
  onUpload,
}: TranscriptEditorProps) {
  const [dragging, setDragging] = useState(false)
  const title = side === 'a' ? 'Transcript A' : 'Transcript B'
  const inputId = `transcript-${side}-content`
  const length = transcript.content.length
  const usage = Math.min(100, (length / maxChars) * 100)
  const lines = transcript.content ? transcript.content.split('\n').length : 0
  const describedBy = [`${inputId}-counter`, error ? `${inputId}-error` : `${inputId}-hint`].join(' ')

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    const file = event.dataTransfer.files?.[0]
    if (file) onUpload(file)
  }

  return (
    <article className={`editor-card editor-card--${side} ${error ? 'editor-card--error' : ''}`} data-testid={`editor-${side}`}>
      <header className="editor-header">
        <span className={`side-tag side-tag--${side}`} aria-hidden="true">{side.toUpperCase()}</span>
        <div className="editor-title">
          <strong>{title}</strong>
          <span>{lines ? `${lines.toLocaleString()} lines` : 'Awaiting testimony'}</span>
        </div>
        <label className="button button--ghost button--sm" htmlFor={`transcript-${side}-file`}>
          <Icon name="upload" />
          <span>Upload .txt</span>
        </label>
        <input
          id={`transcript-${side}-file`}
          className="sr-only"
          type="file"
          accept=".txt,text/plain"
          disabled={disabled}
          aria-label={`Upload ${title} as a plain text file`}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            if (file) onUpload(file)
            event.currentTarget.value = ''
          }}
        />
      </header>

      <div className="field">
        <label className="field-label" htmlFor={`transcript-${side}-label`}>Label</label>
        <input
          id={`transcript-${side}-label`}
          className="text-input"
          value={transcript.label}
          maxLength={100}
          disabled={disabled}
          onChange={(event) => onChange({ ...transcript, label: event.target.value })}
        />
      </div>

      <div
        className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <label className="sr-only" htmlFor={inputId}>{title} text</label>
        <textarea
          id={inputId}
          className="transcript-textarea"
          value={transcript.content}
          maxLength={maxChars}
          disabled={disabled}
          onChange={(event) => onChange({ ...transcript, content: event.target.value })}
          placeholder={'Q. Where were you that evening?\nA. …\n\nPaste testimony here or drop a .txt file.'}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          spellCheck={false}
        />
        {dragging ? (
          <div className="dropzone-overlay" aria-hidden="true">
            <Icon name="file-up" />
            <strong>Drop to load {title}</strong>
          </div>
        ) : null}
      </div>

      <footer className="editor-footer">
        {error ? (
          <span className="field-error" id={`${inputId}-error`} role="alert">
            <Icon name="circle-alert" /> {error}
          </span>
        ) : (
          <span className="field-hint" id={`${inputId}-hint`}>
            {fileName ? <><Icon name="circle-check" /> {fileName}</> : 'Plain text only · not stored after analysis'}
          </span>
        )}
        <span id={`${inputId}-counter`} className="char-meter" aria-label={`${length} of ${maxChars} characters`}>
          <span className="char-meter-bar"><span style={{ width: `${usage}%` }} /></span>
          <span className="mono">{length.toLocaleString()} / {maxChars.toLocaleString()}</span>
        </span>
      </footer>
    </article>
  )
}
