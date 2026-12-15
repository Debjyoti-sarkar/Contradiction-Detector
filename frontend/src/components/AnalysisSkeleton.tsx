import { Icon } from './Icon'

export function AnalysisSkeleton() {
  return (
    <section className="analysis-progress" role="status" aria-live="polite">
      <div className="analysis-progress-heading">
        <span className="analysis-progress-mark"><Icon name="spark" /></span>
        <div>
          <strong>Reviewing the supplied testimony</strong>
          <span>
            Verifying quotations and comparing extracted claims. Scores are calculated by
            the review engine.
          </span>
        </div>
      </div>
      <div className="analysis-skeleton-grid" aria-hidden="true">
        <div className="analysis-skeleton-list">
          <div className="skeleton-line skeleton-line--short" />
          <div className="skeleton-finding">
            <div className="skeleton-line skeleton-line--medium" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-line--short" />
          </div>
          <div className="skeleton-finding">
            <div className="skeleton-line skeleton-line--medium" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-line--short" />
          </div>
        </div>
        <div className="skeleton-detail">
          <div className="skeleton-line skeleton-line--short" />
          <div className="skeleton-line skeleton-line--title" />
          <div className="skeleton-quote-grid">
            <div className="skeleton-quote" />
            <div className="skeleton-quote" />
          </div>
          <div className="skeleton-line skeleton-line--medium" />
          <div className="skeleton-line" />
        </div>
      </div>
      <span className="sr-only">
        Analysis is in progress. This may take a short time.
      </span>
    </section>
  )
}
