# Implementation decisions

## Extraction model versus reasoning engine

The language model extracts candidate claims because transcript understanding is linguistic. Rules in the backend independently verify quotations and classify incompatibilities. This separation keeps final confidence/categories out of model control and makes rule outcomes testable.

## Quote verification before comparison

Claims without an exact unambiguous source quote are excluded. The backend derives source offsets and line references from the original transcript rather than trusting model-provided locations.

## Direct versus inferential categories

Only narrowly supported incompatibilities are direct. Approximate, qualified, routine-versus-specific, or otherwise explainable differences are inferential or filtered. Findings expose limitations and remain pending for human review.

## Temporary in-memory storage

Review and export APIs need a short-lived analysis identifier, so bounded process-local storage is used for this implementation. It avoids introducing an unreviewed database/retention policy but is volatile, non-distributed, and unsuitable for multi-tenant production. A future durable implementation requires explicit security, authorization, retention, and deletion decisions.

## No mock analysis in the product

The UI may show service/configuration and empty/error states, but does not insert example findings. Tests inject synthetic extractor output only through test fixtures.

## Confidence naming

The numeric output is presented as review priority, not confidence in truth or dishonesty. It is calculated after quote verification from explicit backend components and weights, with visible limitations.
