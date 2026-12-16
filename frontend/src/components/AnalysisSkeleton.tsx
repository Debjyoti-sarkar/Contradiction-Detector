import { useEffect, useState } from 'react'
import { Icon } from './Icon'

const STEPS = [
  { title: 'Validating input', detail: 'Checking labels, limits and encoding' },
  { title: 'Extracting claims', detail: 'Identifying factual assertions in each transcript' },
  { title: 'Verifying quotations', detail: 'Matching every quote to the exact source text' },
  { title: 'Classifying & scoring', detail: 'Pairing claims and computing review priority' },
]

/** Visual progress while the backend analyses. Steps advance on a timer because
 * the API is a single request; the final step stays active until it returns. */
export function AnalysisSkeleton() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStep((current) => Math.min(current + 1, STEPS.length - 1))
    }, 1400)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <section className="progress-card glass" role="status" aria-live="polite" data-testid="analysis-progress">
      <div className="progress-head">
        <span className="progress-orb" aria-hidden="true"><Icon name="spark" /></span>
        <div>
          <strong>Analyzing testimony</strong>
          <span>{STEPS[step].title}…</span>
        </div>
      </div>
      <ol className="progress-steps">
        {STEPS.map((item, index) => {
          const state = index < step ? 'done' : index === step ? 'active' : 'todo'
          return (
            <li key={item.title} className={`progress-step progress-step--${state}`}>
              <span className="progress-step-mark" aria-hidden="true">
                {state === 'done' ? <Icon name="check" /> : state === 'active' ? <Icon name="loader" className="spin" /> : index + 1}
              </span>
              <div>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="progress-skeleton" aria-hidden="true">
        <div className="shimmer shimmer--row" />
        <div className="shimmer shimmer--row" />
        <div className="shimmer shimmer--block" />
      </div>
    </section>
  )
}
