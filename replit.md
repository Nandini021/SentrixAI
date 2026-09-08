# SENTRIXAI

SENTRIXAI is a server-authoritative security operations console for continuous Zero Trust evaluation, threat detection, response, TRINETRA AI explanations, threat intelligence, vulnerability lookup, compliance evidence, digital forensics, controlled attack simulation, and tamper-evident audit review.

## Architecture

- `artifacts/sentrixai` — React/Vite light pastel command-center UI.
- `artifacts/api-server` — Express/TypeScript API with authentication, authorization, Zero Trust risk evaluation, ML orchestration, response actions, intelligence routes, and audit-chain verification.
- `lib/db` — PostgreSQL schema and Drizzle ORM.
- `lib/api-spec` — OpenAPI source of truth for the generated API client and Zod contracts.
- `artifacts/api-server/ml` — server-side Python scikit-learn service and persisted model artifacts.

The browser never decides whether a request is trusted, blocked, administrative, or contained. Those decisions are made by the API and persisted in PostgreSQL.

## Security flow

1. Authentication uses scrypt password hashes and opaque, hashed session tokens stored in httpOnly cookies.
2. Protected routes require a valid session; administrative routes additionally require the `ADMIN` role.
3. Zero Trust evaluates identity, device, IP, prior failures, active alerts, and access timing.
4. High-risk decisions are persisted and can create alerts and incidents.
5. ML predictions are advisory detection signals; they never override the Zero Trust authorization decision.
6. User/IP blocks are enforced server-side before protected requests are accepted.
7. Security actions append SHA-256 linked audit blocks. Verification recomputes hashes from immutable event fields.

## ML methodology and limitation

The current Random Forest model is trained from `SYNTHETIC_CICIDS_LIKE_DEVELOPMENT_DATASET_v1`, generated for development in this repository. It is not the CICIDS2017 dataset and its measured metrics must not be treated as benchmark or production performance. Model metadata exposes the dataset identifier, feature names, evaluation metrics, confusion matrix, and this limitation.

## TRINETRA AI

TRINETRA AI receives alert/risk context through a server endpoint and returns advisory explanations and recommendations. Recommendations do not execute containment automatically. If no supported provider is configured, the API explicitly reports `RULE-BASED FALLBACK` / `NOT CONFIGURED`; it does not pretend that a provider-generated response exists.

## Threat intelligence and vulnerability lookup

- AbuseIPDB is called only when `ABUSEIPDB_API_KEY` is configured. Otherwise the UI reports `Not configured`.
- NVD results are fetched from the NVD API at request time. API failures are reported as unavailable; no CVEs or reputation scores are fabricated.

## Compliance and forensics

Compliance controls are persisted with `PASS`, `FAIL`, `WARNING`, or `NOT_CHECKED` status and evidence notes. The product does not claim SOC 2, ISO 27001, or any other certification.

Forensics queries persisted risk-evaluation records and supports filtering by user, IP, device, risk level, score range, and date range. Empty results are shown as empty rather than seeded demo events.

## Controlled attack simulation

The admin-only simulation executes the real demonstration path:

`security event → Zero Trust evaluation → persisted ML prediction → alert → incident → containment block → audit block → integrity verification`

The simulated source IP is clearly marked as a controlled demonstration value. It is not evidence of a real attack.

## Environment variables

Required:

- `DATABASE_URL` — PostgreSQL connection string.
- `PORT` — supplied by the workflow for the API and web services.

Optional:

- `ALLOWED_ORIGINS` or `FRONTEND_ORIGIN` — comma-separated browser origins allowed for credentialed CORS. If unset, same-origin requests remain allowed and no cross-origin origin is allowlisted.
- `ABUSEIPDB_API_KEY` — enables AbuseIPDB lookups.
- `PYTHON_BIN` — override the Python interpreter used by the server-side ML service.
- `LOG_LEVEL` — API logger level.

Never put provider keys, database credentials, session secrets, or password values in frontend code.

## Local setup

```bash
pnpm install --no-frozen-lockfile
pnpm --filter @workspace/db run push
pnpm run typecheck
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/sentrixai run dev
```

The web artifact uses the workflow-provided `PORT` and `BASE_PATH`. The API uses its workflow-provided `PORT`.

## Verification

- `pnpm run typecheck`
- `pnpm --filter @workspace/api-server run build`
- `PORT=19411 BASE_PATH=/ pnpm --filter @workspace/sentrixai run build`
- Compile the API server test project and run `audit-crypto.test.ts` with Node's test runner.
- Verify protected endpoints return `401` without a session.
- Verify model metadata, real prediction, audit tamper cases, and provider-not-configured behavior.

## Known limitations

- The current model uses synthetic development data and is not production-ready without representative, governed training data and independent evaluation.
- AbuseIPDB and email delivery remain unavailable until their optional provider integrations are implemented and configured.
- TRINETRA AI currently uses an explicitly labeled rule-based fallback rather than claiming an external model response.
- A production deployment still needs a real admin account, provider policy review, monitoring, rate limiting, and an operational incident-response runbook.