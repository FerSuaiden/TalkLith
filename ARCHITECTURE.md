# Talklith architecture

## Runtime and source map

- `app/`: App Router marketing, authentication, dashboard, exercise, recorder, history, reports, progress, settings and API routes.
- `components/`: responsive UI, recording state machine and charts.
- `lib/`: database, authentication, exercises, rate limits, storage, entitlements and schemas.
- `analysis/`: media validation, Python audio features (`analysis/python`), delivery rules, content checklist with claim check, on-device eye-contact summary and pipeline.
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

## Analysis contract (report 2.0)

1. **Validate and prepare** (`analysis/media.ts`): ffprobe validates streams and duration (3 s to 3 min); a stream-copy remux makes MediaRecorder WebM seekable for timestamped playback; ffmpeg extracts 16 kHz mono WAV. A fixed -35 dB energy check only rejects nearly empty recordings.
2. **Audio features** (`analysis/python/talklith_audio.py`, subprocess via `analysis/audio-features.ts`): verbatim Whisper words with timestamps (fillers kept, repetition loops removed), Silero VAD speech segments, Praat pitch in semitones around the speaker's median (75 Hz floor against mains hum), per 15 s windows.
3. **Delivery** (`analysis/delivery.ts`): pace, fillers per minute, pauses and hesitation pauses, pitch variation, the user's baseline (median of their last five 2.0 analyses, from two on), up to three timestamped moments, and the single focus for the next attempt.
4. **Content** (`analysis/coach.ts`, `lib/llm.ts`): Gemini or OpenAI structured output with a category-specific checklist; quotes must be exact transcript substrings; one fix, drill and rewrite; a second call lists unsupported claims and decides whether the rewrite is shown as the user's answer or as an example structure. `POST /api/sessions/:id/rewrite` rewrites with facts the user supplies and is rejected if the check still finds additions.
5. **Eye contact** (`analysis/gaze.ts`, browser): Face Landmarker features (iris offset, eyelid opening, head turn) against a countdown calibration; only `{share away/down, intervals}` is uploaded and validated by `gazeSchema`.
6. **Read & explain** (`lib/briefings.ts`, `analysis/explain-coach.ts`, `/explain`): sessions store `briefing: {id, audience}`; the coach receives the excerpt, main idea and key points and returns main idea / key point coverage / inaccuracies (transcript quote + source quote, both verified) / explanation checks / one fix. Focus priority: accuracy > main idea > coverage > delivery > explanation polish.
7. **Report** (`lib/report.ts`): `version: '2.0'`, written together with `Session.analysisVersion`. Attempts are compared only within the same version (`lib/progress.ts`). Provider errors produce a partial report with the credit returned; nothing is fabricated.

## Security and privacy

NextAuth HTTP-only, SameSite cookies; Secure cookies in HTTPS production. Credentials are hashed with bcrypt (12 rounds); authentication is database-rate-limited. Secrets are server-only. Mutations enforce the configured exact origin. APIs validate ownership on every access. Rate limits use shared PostgreSQL counters, not process memory. Uploads are capped at 24 MiB and media at three minutes, with authoritative ffprobe validation before external transfer. No provider call occurs without upload consent. Request body limits must also be enforced at the reverse proxy before buffering multipart bodies.

Private recording storage is outside `public/`; files use random keys, private permissions and no public listing. S3 must have public access blocked and lifecycle deletion configured. Presigned read URLs expire in 60 seconds; authorization precedes signing. Recordings expire after 24 hours by default and are swept by the worker. Reports remain until user deletion. Disk deployments need a persistent shared volume. Temporary analysis files are removed in `finally`. Deletion racing with worker execution cannot resurrect a record; deleting running sessions is temporarily rejected. Vendor-side retention follows the configured provider's contract, not the application's disk policy. No compliance claims.

## Billing and cost control

Free grants two analyses over account lifetime. Pro is $19.99 USD/month, with `PRO_MONTHLY_ANALYSES` default 30 per verified subscription billing period. `STRIPE_PRICE_ID` must resolve to that monthly USD amount before Checkout is offered. Pro exercise and submission checks are server-side. Reservation and free/Pro bucket selection occur inside a serializable transaction with a per-user advisory lock. Failed jobs release exactly once; deletion never restores completed credits. Canonical Stripe subscription state and paid-through period determine access; cancellation at period end retains access until expiry. Redirect query parameters cannot change entitlement. Unconfigured Stripe returns an actionable error and never simulates a successful purchase.

## Deployment

Use a Node-compatible host with ffmpeg, worker, PostgreSQL, shared private disk or S3, HTTPS and a reverse proxy with request-size/time limits. `docker compose` supplies the application, worker and local PostgreSQL; local Node development can use just the database service. Configure secrets outside source control. Run Prisma migrations before starting application processes. The worker must run continuously to process jobs and enforce retention. Cloudflare Sites cannot host the selected ffmpeg subprocess pipeline; deployment is intentionally not represented as complete.
