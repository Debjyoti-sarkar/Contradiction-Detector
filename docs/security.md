# Security and sensitive-data handling

## Important deployment warning

This repository does not implement user authentication, authorization, tenant isolation, rate limiting, persistent encrypted storage, or audit logging. Do not expose the app directly to the public internet or process confidential matter data until those controls are supplied by a reviewed access-control gateway and deployment environment. CORS configuration does not provide these controls.

## Application safeguards

- `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) is read by the backend only from its environment or `backend/.env`. Never use a `VITE_` variable for secrets. Do not commit `.env` files.
- The frontend does not contain the API key. Model extraction is disabled when the backend key is absent; the API returns an explicit unavailable error instead of demo findings.
- Request bodies and each transcript have configured size limits. Validation responses omit submitted values.
- Extracted claims are schema-validated; quotations must match the submitted source exactly and unambiguously before a finding can be created.
- The review store is bounded and TTL-limited, and retains findings/reviewer metadata rather than full transcripts. This does not make the contents anonymous or durable storage safe.
- Machine-generated output is labeled as investigative assistance requiring human review.

## Before handling real case data

1. Put the service behind TLS and a reviewed gateway enforcing authentication, matter-level authorization, tenant isolation, request quotas, and abuse protection.
2. Confirm client confidentiality requirements, data-processing terms, provider retention/training settings, regional processing, and any privilege implications. Transcript text is sent to the configured Gemini Developer API for extraction; consult current Google terms rather than assuming zero retention.
3. Prevent sensitive request bodies, response bodies, API keys, and reviewer notes from entering application, proxy, analytics, crash, and tracing logs.
4. Decide retention, deletion, backup, access-review, incident-response, and key-rotation procedures before adding durable storage.
5. Review the API, dependencies, container, gateway, and deployment configuration with qualified security and legal professionals.

The controls above are deployment prerequisites, not implemented product features. The sample Render blueprint is an operational starting point only and must not be used to publish an unprotected instance.
