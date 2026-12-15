import type { TranscriptInput } from '../types/api'
import { Icon } from './Icon'

export interface SamplePreset {
  id: string
  title: string
  description: string
  witnessName: string
  transcriptA: TranscriptInput
  transcriptB: TranscriptInput
}

const PRESETS: SamplePreset[] = [
  {
    id: 'location',
    title: 'Presence and departure',
    description: 'Two synthetic statements about one evening.',
    witnessName: 'Synthetic Sample Witness',
    transcriptA: {
      label: 'Synthetic · Prior deposition',
      content: 'Q. Where were you that evening?\nA. I was at home all evening.',
    },
    transcriptB: {
      label: 'Synthetic · Current testimony',
      content: 'Q. What happened that evening?\nA. I left home that evening to buy groceries.',
    },
  },
  {
    id: 'payment',
    title: 'Invoice payment',
    description: 'A synthetic example about a payment date.',
    witnessName: 'Synthetic Sample Witness',
    transcriptA: {
      label: 'Synthetic · Prior deposition',
      content: 'Q. Was the invoice paid?\nA. I paid the invoice in full on Friday.',
    },
    transcriptB: {
      label: 'Synthetic · Current testimony',
      content: 'Q. Did you pay the invoice?\nA. I did not pay that invoice on Friday.',
    },
  },
]

interface SamplePresetsProps {
  disabled?: boolean
  onSelect: (preset: SamplePreset) => void
}

export function SamplePresets({ disabled = false, onSelect }: SamplePresetsProps) {
  return (
    <section className="sample-presets" aria-labelledby="sample-presets-heading">
      <div className="sample-presets-heading">
        <span className="sample-presets-icon"><Icon name="file" /></span>
        <div>
          <h3 id="sample-presets-heading">Start with a synthetic sample</h3>
          <p>Examples only fill the transcript fields. They never create analysis results.</p>
        </div>
      </div>
      <div className="sample-preset-list">
        {PRESETS.map((preset) => (
          <button
            className="sample-preset"
            disabled={disabled}
            key={preset.id}
            onClick={() => onSelect(preset)}
            type="button"
          >
            <span>
              <strong>{preset.title}</strong>
              <small>{preset.description}</small>
            </span>
            <Icon name="arrow" />
          </button>
        ))}
      </div>
      <p className="sample-safety-note">
        Synthetic text is clearly labeled. Findings still require a configured backend analysis.
      </p>
    </section>
  )
}
