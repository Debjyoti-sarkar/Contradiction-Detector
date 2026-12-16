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
    <section className="presets" aria-labelledby="sample-presets-heading">
      <div className="presets-head">
        <Icon name="spark" />
        <div>
          <h3 id="sample-presets-heading">Try a synthetic sample</h3>
          <p>Fills the fields only — results always come from the analysis engine.</p>
        </div>
      </div>
      <div className="presets-list">
        {PRESETS.map((preset) => (
          <button
            className="preset-card"
            disabled={disabled}
            key={preset.id}
            onClick={() => onSelect(preset)}
            type="button"
            data-testid={`preset-${preset.id}`}
          >
            <span>
              <strong>{preset.title}</strong>
              <small>{preset.description}</small>
            </span>
            <Icon name="arrow" />
          </button>
        ))}
      </div>
    </section>
  )
}
