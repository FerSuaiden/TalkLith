# Talklith architecture

## Runtime and source map

- `app/`: App Router marketing, authentication, dashboard, exercise, recorder, history, reports, progress, settings and API routes.
- `components/`: responsive UI, recording state machine and charts.
- `lib/`: database, authentication, exercises, rate limits, storage, entitlements and schemas.
- `analysis/`: media validation, ffmpeg audio metrics, transcription, evidence-checked content rubric, visual calculations and pipeline.
- `scripts/worker.ts`: durable PostgreSQL-backed job consumer and retention cleanup.
- `prisma/`: user, session, usage bucket, rate-limit bucket, billing event and migrations.
- `tests/`: deterministic critical-path tests, integration tests and browser flows. Provider mocks are test-only.

Two Node processes share PostgreSQL and private storage: the Next.js HTTP server and the worker. No in-process fire-and-forget jobs. Worker claims use an atomic conditional update; leases make interrupted jobs explicitly fail and release reserved allowance. Automatic provider retries are limited to avoid unbounded cost; user retries create a new analysis only after allowance checks. Uploads must finish before a session becomes queued.

## Data and API

User stores normalized email, bcrypt hash, name, weekly goal, focus and verified Stripe subscription state. Session belongs to exactly one user, records exercise ID, analysis version, server-verified duration, recording key, explicit processing consent time, structured report and job status. UsageBucket reserves one analysis at submission and retains completed usage even if a session is deleted. Failed analyses release their reservation transactionally. Requests for another user's session return 404.

- `POST /api/register`: validated account creation, bounded password length and rate limiting.
- `/api/auth/*`: NextAuth credential sign-in, CSRF-protected session handling.
- `GET /api/status`: analysis and billing availability, no secrets.
- `POST /api/sessions`: authenticated bounded multipart upload, consent, exercise entitlement, atomic allowance reservation, durable queue entry.
- `GET /api/sessions/:id`: owner-only job polling/report.
- `GET /api/sessions/:id/media`: owner-only playback; private disk stream or short-lived S3 redirect.
- `DELETE /api/sessions/:id`: delete media and transcript/report, preserve consumed allowance.
- `POST /api/billing/checkout`, `POST /api/billing/portal`: authenticated same-origin Stripe operations.
- `POST /api/billing/webhook`: raw-body signature verification, event ledger, canonical subscription retrieval.
- `PATCH /api/account`: weekly goal and training focus.
- `DELETE /api/account`: password-confirmed account erasure, media deletion and subscription cancellation.

## Analysis contract

1. Worker downloads to a private temporary file, validates streams and duration using ffprobe, caps wall time and audio length, rejects missing audio or invalid media, extracts mono MP3 with ffmpeg.
2. Module A measures recording duration, ASR-derived WPM, filler candidates, immediate repetitions, low-energy intervals (fixed -35 dB, >=0.5 s) and recording mean/peak amplitude. It does not label energy as neural VAD, clinical fluency, loudness in physical units, confidence or emotion.
3. Module B accepts optional client-computed MediaPipe summaries with provenance and quality gates. Only shoulder-camera tilt and relative nose/wrist displacement are supported. Poor visibility means unavailable, never poor posture. No body-language score.
4. Module C sends the transcript and exercise context to OpenAI, requesting a Zod-validated rubric (relevance, clarity, structure, conciseness, examples). Scores are 1–5 ordinal coaching indicators with explicit anchors, not diagnoses. Recommendations require exact transcript evidence; invalid evidence is discarded.
5. Module D combines objective observations with at most three prioritized, evidence-backed practice actions, strengths, alternative phrasing and a next exercise. Provider errors surface as failed or partial reports, with no fabricated fallback content.

## Security and privacy

NextAuth HTTP-only, SameSite cookies; Secure cookies in HTTPS production. Credentials are hashed with bcrypt (12 rounds); authentication is database-rate-limited. Secrets are server-only. Mutations enforce the configured exact origin. APIs validate ownership on every access. Rate limits use shared PostgreSQL counters, not process memory. Uploads are capped at 24 MiB and media at three minutes, with authoritative ffprobe validation before external transfer. No provider call occurs without upload consent. Request body limits must also be enforced at the reverse proxy before buffering multipart bodies.

Private recording storage is outside `public/`; files use random keys, private permissions and no public listing. S3 must have public access blocked and lifecycle deletion configured. Presigned read URLs expire in 60 seconds; authorization precedes signing. Recordings expire after 24 hours by default and are swept by the worker. Reports remain until user deletion. Disk deployments need a persistent shared volume. Temporary analysis files are removed in `finally`. Deletion racing with worker execution cannot resurrect a record; deleting running sessions is temporarily rejected. Vendor-side retention follows the configured provider's contract, not the application's disk policy. No compliance claims.

## Billing and cost control

Free grants two analyses over account lifetime. Pro is $19.99 USD/month, with `PRO_MONTHLY_ANALYSES` default 30 per verified subscription billing period. `STRIPE_PRICE_ID` must resolve to that monthly USD amount before Checkout is offered. Pro exercise and submission checks are server-side. Reservation and free/Pro bucket selection occur inside a serializable transaction with a per-user advisory lock. Failed jobs release exactly once; deletion never restores completed credits. Canonical Stripe subscription state and paid-through period determine access; cancellation at period end retains access until expiry. Redirect query parameters cannot change entitlement. Unconfigured Stripe returns an actionable error and never simulates a successful purchase.

## Deployment

Use a Node-compatible host with ffmpeg, worker, PostgreSQL, shared private disk or S3, HTTPS and a reverse proxy with request-size/time limits. `docker compose` supplies the application, worker and local PostgreSQL; local Node development can use just the database service. Configure secrets outside source control. Run Prisma migrations before starting application processes. The worker must run continuously to process jobs and enforce retention. Cloudflare Sites cannot host the selected ffmpeg subprocess pipeline; deployment is intentionally not represented as complete.
