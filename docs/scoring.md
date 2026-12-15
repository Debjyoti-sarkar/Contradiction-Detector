# Classification and review-priority scoring

## Extraction is not adjudication

The model extracts structured witness claims. It does not choose a final finding category, assign a confidence score, or decide credibility. The backend rejects claims with unverified, ambiguous, or fabricated quotations, then compares only eligible witness statements.

## Direct and inferential findings

- **Direct** identifies claims that assert and deny the same proposition, or a specific rule-based conflict such as continuous presence versus departure from the same location. The system requires sufficiently aligned subject, event, relevant people, time, and object. Qualified wording and temporal uncertainty are surfaced as limitations rather than silently treated as certainty.
- **Inferential** marks materially different claims that could conflict but admit reasonable explanations, such as a general routine versus a specific recollection or different approximate values. This category is a prompt for further review, not a conclusion that both statements cannot be true.

The engine suppresses hypothetical statements, non-witness assertions, incompatible events, scope mismatches, and pairs that do not establish an incompatibility. Exact wording is retained. The classification rationale explains the rule applied; it does not determine intent or truthfulness.

## Independently calculated score

The API calculates a deterministic review-priority score from verified claims:

```text
0.35 × proposition match
+ 0.30 × incompatibility strength
+ 0.20 × temporal alignment
+ 0.15 × evidence specificity
```

Each component is bounded from 0 to 1. Evidence specificity is based on the shorter verified quote (up to 120 characters), with a small increase for verified source context. When limitations exist, evidence specificity is reduced by 25% and the aggregate is multiplied by 0.8. The result is rounded to an integer from 0 to 100. `HIGH_PRIORITY_THRESHOLD` and `MEDIUM_PRIORITY_THRESHOLD` configure labels; defaults are 0.80 and 0.60.

This score is **not** a probability, statistical confidence interval, credibility estimate, or probability of dishonesty. It is an auditable ordering aid. Reviewers should consider transcript context, question form, objections, corrections, interpretation, and records outside the system.

## Known limitations

The extractor can omit or misinterpret claims; the deterministic engine can only compare what it receives. Approximate language, pronouns, dates, event identity, and geographic scope may be ambiguous. Quote verification proves only that the quoted text occurs in the submitted text, not that it is accurate testimony or complete context. Human review is required before relying on any result.
