import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  failed: boolean
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Do not log transcript content; component stack only.
    console.error('Verity UI error:', error.name, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="fatal-error" role="alert">
        <h1>Something went wrong</h1>
        <p>The interface hit an unexpected error. Your transcripts were not stored.</p>
        <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
          Reload Verity
        </button>
      </div>
    )
  }
}
