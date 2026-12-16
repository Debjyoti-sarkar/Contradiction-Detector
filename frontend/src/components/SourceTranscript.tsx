import { useEffect, useMemo, useRef } from 'react'
import { buildSegments } from '../lib/segments'
import { Icon } from './Icon'

interface SourceTranscriptProps {
  side: 'a' | 'b'
  label: string
  content: string
  startOffset: number
  endOffset: number
  startLine: number
  endLine: number
}

export function SourceTranscript({
  side,
  label,
  content,
  startOffset,
  endOffset,
  startLine,
  endLine,
}: SourceTranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const segments = useMemo(
    () => buildSegments(content, startOffset, endOffset),
    [content, startOffset, endOffset],
  )

  useEffect(() => {
    const container = scrollRef.current
    const target = container?.querySelector<HTMLElement>('mark')
    if (container && target) {
      container.scrollTo({
        top: Math.max(0, target.offsetTop - container.clientHeight / 3),
        behavior: 'smooth',
      })
    }
  }, [segments])

  return (
    <article className={`source-card source-card--${side}`} data-testid={`source-${side}`}>
      <header className="source-card-header">
        <span className={`side-tag side-tag--${side}`} aria-hidden="true">{side.toUpperCase()}</span>
        <div className="editor-title">
          <strong>{label}</strong>
          <span>Transcript {side.toUpperCase()}</span>
        </div>
        <span className="mono-chip">
          <Icon name="file" />
          {startLine === endLine ? `L${startLine}` : `L${startLine}–${endLine}`}
        </span>
      </header>
      <div className="source-scroll" ref={scrollRef} tabIndex={0} aria-label={`${label} with highlighted quotation`}>
        <ol className="source-lines">
          {segments.map((segment) => (
            <li
              key={segment.line}
              className={segment.marked ? 'source-line source-line--hit' : 'source-line'}
            >
              <span className="source-line-no" aria-hidden="true">{segment.line}</span>
              <span className="source-line-text">
                {segment.before}
                {segment.marked ? <mark>{segment.marked}</mark> : null}
                {segment.after}
                {!segment.before && !segment.marked && !segment.after ? '\u00a0' : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </article>
  )
}
