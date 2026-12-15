export type FindingCategory = 'direct' | 'inferential'
export type ReviewPriority = 'high' | 'medium' | 'low'
export type ReviewStatus = 'pending' | 'confirmed' | 'rejected' | 'flagged'
export type ExportFormat = 'pdf' | 'csv' | 'json'

export interface TranscriptInput {
  label: string
  content: string
}

export interface AnalysisRequest {
  witness_name: string
  transcript_a: TranscriptInput
  transcript_b: TranscriptInput
}

export interface EvidenceQuote {
  transcript_id: string
  transcript_label: string
  exact_quote: string
  start_offset: number
  end_offset: number
  start_line: number
  end_line: number
  line_numbers_generated: boolean
}

export interface ConfidenceComponents {
  proposition_match: number
  incompatibility_strength: number
  temporal_alignment: number
  evidence_specificity: number
}

export interface ConfidenceBreakdown {
  score: number
  priority: ReviewPriority
  components: ConfidenceComponents
  formula: string
  explanation: string
  rules_applied: string[]
}

export interface Finding {
  finding_id: string
  category: FindingCategory
  priority: ReviewPriority
  summary: string
  explanation: string
  classification_rationale: string
  quote_a: EvidenceQuote
  quote_b: EvidenceQuote
  confidence: ConfidenceBreakdown
  limitations: string[]
  review_status: ReviewStatus
  reviewer_note: string
}

export interface AnalysisResult {
  analysis_id: string
  created_at: string
  engine_version: string
  witness_name: string
  transcript_a_label: string
  transcript_b_label: string
  counts: {
    direct: number
    inferential: number
    requiring_review: number
    filtered_non_contradictions: number
  }
  findings: Finding[]
  limitations: string[]
  legal_use_disclaimer: string
}

export interface ClientConfig {
  version: string
  max_transcript_chars: number
  supported_file_types: string[]
  analysis_available: boolean
  confidence_is_review_priority: boolean
}

export interface TranscriptValidationResult {
  valid: boolean
  transcript_a_characters: number
  transcript_b_characters: number
  warnings: string[]
}

export interface ReviewUpdate {
  analysis_id: string
  finding_id: string
  review_status: ReviewStatus
  reviewer_note: string
}

export interface ApiHealth {
  status: string
  version: string
}
