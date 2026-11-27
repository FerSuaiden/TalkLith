# Talklith

**Speak with impact.** A working communication-practice MVP with a restrained dark interface, private recordings, asynchronous analysis, evidence-backed content coaching, and a repeatable practice loop. All product copy is American English.

## Quick start

Requirements: Node **20.19+** (Node 22 recommended), npm, Docker or PostgreSQL 17+, and `ffmpeg` / `ffprobe` on PATH. Camera access requires HTTPS or localhost.

```bash
npm ci
npm run setup
# Creates a gitignored .env with a random session secret; downloads local MediaPipe assets.
docker compose up -d db
npm run db:migrate
npm run dev
```

Open **http://localhost:3000**, then create an account. In another terminal:

```bash
npm run worker
```

The database uses port **54329**, bound to loopback, to avoid colliding with an existing PostgreSQL installation. `docker-compose.yml` uses disposable development database credentials; replace them for hosted infrastructure. The app must use the same exact origin as `NEXTAUTH_URL`; use `localhost`, not `127.0.0.1`, with the default configuration.

### Enable real AI analysis

Set these in `.env`, then restart the web server and worker:

```dotenv
OPENAI_API_KEY=your-server-only-key
TRANSCRIPTION_MODEL=gpt-transcribe
COACH_MODEL=gpt-6-luna
```

Models are configurable because account access and API availability vary. `gpt-transcribe` follows the current transcription documentation; no deprecated word-timestamp model is required. The content model must support Responses API structured outputs. Keys never go to the browser. The app sends extracted audio to the transcription API and a transcript to the content model only after explicit consent. A user must submit at least three seconds and at most three minutes of valid audio. Uploads are limited to 24 MiB.

Without a key, account creation, preferences, the exercise library, preparation, camera/audio recording, playback, retry, and downloading a recording work. The app clearly states that analysis is unavailable and does not fabricate a report or consume an analysis. An independent worker is required for processing, stale-job recovery, and media deletion.

### Enable Stripe in test mode first

1. Create a recurring **$19.99 USD / month** price in Stripe; the backend verifies the amount, currency and recurrence before Checkout.
2. Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET` in `.env`.
3. Configure Stripe's customer portal with payment methods and cancellation. Disable changing to unrecognized prices or modifying subscription quantity; this MVP recognizes one configured price.
4. Forward signed events locally:

```bash
stripe listen --forward-to localhost:3000/api/billing/webhook
```

Subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. The app retrieves canonical subscription state before applying access, serializes events, and ignores duplicate event IDs. A checkout success URL never grants Pro access. Free provides **two lifetime analyses**; Pro defaults to **30 per verified billing period**, configurable with `PRO_MONTHLY_ANALYSES`. Pending jobs reserve credits atomically. Failed or partial analyses return credits once. Deleting completed sessions does not refund usage. Cancel at period end retains access until the paid period ends. No configured Stripe credentials means no checkout, payment simulation or claimed activation.

## Capabilities and verification status

| Capability                         | Implementation                                                                                                                                    | Verification                                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketing, dashboard and exercises | Responsive dark design, custom geometric wordmark, locally served Manrope / Geist / Geist Mono; nine exercises across seven categories            | Desktop/mobile Chromium browser flows and screenshots                                                                                                      |
| Authentication                     | NextAuth credentials, bcrypt, persistent PostgreSQL users, protected pages and APIs                                                               | Real browser registration/login; API ownership tests                                                                                                       |
| Recording and playback             | MediaRecorder, 30-second preparation, 3-second countdown, timer, live microphone level, camera/audio modes, local download and retry              | Chromium with synthetic capture devices; physical Safari/iOS/Android devices still need testing                                                            |
| Private upload and queue           | Consent, size limit, durable queue, owner authorization, upload progress and retention                                                            | Real PostgreSQL integration tests; simulated provider boundary                                                                                             |
| Transcription                      | Real OpenAI audio API integration, bounded MP3 extraction                                                                                         | Provider mocked in tests; **live inference has not been run without credentials**                                                                          |
| Speech measurements                | FFprobe duration, transcript-based WPM, conservative filler candidates and immediate repetitions; FFmpeg low-energy intervals and mean/peak dBFS  | Real FFmpeg processing of generated tone/silence fixtures; no representative human recording supplied                                                      |
| Content coaching                   | Responses structured outputs with Zod, explicit rubric, exact evidence substring validation, up to three recommendations and alternative phrasing | Test-only provider mocks and evidence validation; rubric calibration remains unvalidated                                                                   |
| Visual observations                | Optional browser MediaPipe Pose, landmark visibility gates, shoulder-camera angle, relative nose displacement and wrist travel                    | Browser model/WASM initialization with synthetic video and calculation/uncertainty tests; experimental and uncalibrated                                    |
| History, goals and deletion        | Persistent history, goal/focus preferences, per-session and password-confirmed account deletion                                                   | Browser preference persistence and database ownership/deletion tests                                                                                       |
| Progress and programs              | Exercise sequences, actual activity, same-exercise/version comparisons and Recharts trends; Pro gated                                             | Deterministic trend/streak/version tests; no seeded user improvement                                                                                       |
| Billing                            | Verified webhooks, event deduplication, canonical status, price verification, server entitlements, portal, reservation concurrency                | Local entitlement, raw signature verification and duplicate event tests; **live Stripe Checkout/subscription lifecycle needs configured test credentials** |
| Storage                            | Private disk by default; optional private S3-compatible driver and 60-second playback URLs                                                        | Disk, owner checks, and raw media expiry in an independent worker process tested; S3 must be tested against your selected bucket                           |

The public landing-page report is an explicitly **illustrative example**, never a user's report. There are no fabricated testimonials, customer counts, endorsements or performance gains.

## What the measurements mean

- Speaking pace is recognized word count divided by total recording duration. Pauses remain in the denominator. There is no universal ideal rate.
- Filler estimates count only `um`, `uh`, `erm`, and `hmm` in the transcript. ASR may omit them. Context-dependent `like`, `so`, and `you know` are not automatically penalized.
- Low-energy intervals use FFmpeg at **-35 dB for at least 0.5 s**. They are not neural VAD or verified speech pauses. Mean/peak dBFS reflect recording amplitude, not calibrated physical loudness.
- Content rubric scores are 1–5 subjective coaching indicators, with explicit anchors and verbatim evidence. Unsupported evidence and duplicate rubric dimensions are removed. No overall communication score is invented.
- Word-level timing, verified speech activity, pitch/prosodic variation, gaze and facial/hand articulation are **unavailable**, not estimated behind the scenes. Wrist travel varies with duration and sampling and is not compared between attempts.
- Camera position and visibility affect visual observations. Insufficient framing produces an unavailable result. Natural movement, accent, disability, and speech differences are not assigned automatic penalties.

## Storage and retention

Local recordings go to `.data/recordings`, outside public assets, with private filesystem permissions and random keys. The web and worker processes must share this directory. Playback is owner-authorized with HTTP byte-range support. Default expiry is 24 hours, configurable downwards with `RECORDING_RETENTION_HOURS`; access ends at expiry and the worker sweeps every minute. Failed jobs remove raw recordings. Temporary decoding files are removed in `finally`. Transcripts/reports persist until user deletion. Provider-side retention follows its own terms.

For production S3, set `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT`, and standard AWS credentials. Block public access; grant only required object operations; configure an independent bucket lifecycle for 24-hour media retention and a CORS policy appropriate for your exact application origin. S3 URL access is authorized first, then signed for 60 seconds. Set a lifecycle rule even when the application worker is running.

## Tests and production build

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Integration tests require a **dedicated database whose name ends in `_test`**. They never use the development database as a fallback:

```bash
docker compose exec -T db createdb -U talklith talklith_test
DATABASE_URL='postgresql://talklith:talklith_local@localhost:54329/talklith_test?schema=public' npm run db:migrate
TEST_DATABASE_URL='postgresql://talklith:talklith_local@localhost:54329/talklith_test?schema=public' npm run test:integration
```

Browser tests create and remove a unique test account in the local application database and use synthetic camera/microphone devices. They expect analysis and billing to be unconfigured; use a separate local test environment if your app has live keys. To use an already installed Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH`. Unit and integration tests use generated media and explicitly mocked API providers; **these tests are not evidence of live AI accuracy**.

## Container deployment

```bash
docker compose --profile full up --build
```

Use a Node host with FFmpeg, a continuously running worker, PostgreSQL, and persistent shared storage or S3. Put HTTPS and a reverse proxy in front of the app. Enforce a **25 MiB request body ceiling before buffering** and allow enough time for upload; analysis happens asynchronously. Restrict database exposure and replace development passwords. Keep runtime secrets outside images/source. Apply the checked-in Prisma migration before app startup. Both full-compose services wait for database health and apply idempotent migrations.

This server application uses subprocesses and cannot run as a static export or a Cloudflare Sites Worker. No hosted deployment has been made. The local implementation preserves the requested Next.js/PostgreSQL stack.

## Remaining production work

- Add email verification, account recovery and an operational support channel before public customer acquisition. Registration is rate-limited, but account-based free credits do not prevent all multi-account abuse.
- Validate Stripe's full test-mode lifecycle, selected S3 provider, reverse-proxy limits, backups and restore, and failure recovery in the target host.
- Run representative speech, accent, accessibility, noise, lighting, and mobile-device evaluations; calibrate human/LLM rubric agreement before making performance claims.
- Replace the MVP legal notices with operating-business identity, contact information, refund policy, vendor/backup retention terms and jurisdiction-specific review.
- Add operational alerting and provider spend caps, tune the monthly allowance from measured inference costs, and review model/version changes.

See [RESEARCH.md](RESEARCH.md) for the source and license comparison and [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, data model and pipeline behavior. No claim of legal compliance, psychological inference, or guaranteed communication improvement is made.
