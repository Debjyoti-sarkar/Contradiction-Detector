export interface Segment {
  line: number
  before: string
  marked: string
  after: string
}

/** Splits text into numbered lines, marking the [start, end) character range. */
export function buildSegments(content: string, startOffset: number, endOffset: number): Segment[] {
  const start = Math.max(0, Math.min(startOffset, content.length))
  const end = Math.max(start, Math.min(endOffset, content.length))
  const segments: Segment[] = []
  let cursor = 0
  content.split('\n').forEach((text, index) => {
    const lineStart = cursor
    const lineEnd = cursor + text.length
    const markStart = Math.max(start, lineStart)
    const markEnd = Math.min(end, lineEnd)
    if (markEnd > markStart) {
      segments.push({
        line: index + 1,
        before: text.slice(0, markStart - lineStart),
        marked: text.slice(markStart - lineStart, markEnd - lineStart),
        after: text.slice(markEnd - lineStart),
      })
    } else {
      segments.push({ line: index + 1, before: text, marked: '', after: '' })
    }
    cursor = lineEnd + 1
  })
  return segments
}
