# Talklith

**Speak with impact.** A working communication-practice MVP with a restrained dark interface, private recordings, asynchronous analysis, evidence-backed content coaching, and a repeatable practice loop. All product copy is American English.

## Quick start

Requirements: Node **20.19+** (Node 22 recommended), npm, **Python 3.11+**, Docker or PostgreSQL 17+, and `ffmpeg` / `ffprobe` on PATH. Camera access requires HTTPS or localhost.

```bash
npm ci
npm run setup
# Creates a gitignored .env with a random session secret; downloads local MediaPipe assets.
npm run analysis:setup
# Python 3.11+ venv for the worker's audio analysis (faster-whisper, Silero VAD, Praat). CPU only, no GPU needed.
docker compose up -d --wait db
npm run db:migrate
npm run dev
```

Open **http://localhost:3000**, then create an account. In another terminal:

```bash
npm run worker
```

The database uses port **54329**, bound to loopback, to avoid colliding with an existing PostgreSQL installation. `docker-compose.yml` uses disposable development database credentials; replace them for hosted infrastructure. The app must use the same exact origin as `NEXTAUTH_URL`; use `localhost`, not `127.0.0.1`, with the default configuration.

The audio environment pins `av==18.1.1` for compatibility with faster-whisper 1.2.1; PyAV 19 breaks decoding. `npm run test:python` uses the analysis virtual environment and checks a real WAV decoder without downloading models.

### Analysis 2.0: how feedback is produced

Set one language-model key in `.env`, then restart the web server and worker:

```dotenv
GEMINI_API_KEY=your-server-only-key        # default provider (gemini-3.5-flash-lite)
# or OPENAI_API_KEY=... (LLM_PROVIDER=openai to force it when both are set); COACH_MODEL overrides the model
TALKLITH_PYTHON=.venv-analysis/bin/python  # created by npm run analysis:setup
```

1. **Audio, on our server.** The worker runs `analysis/python/talklith_audio.py`: Whisper large-v3-turbo (faster-whisper, int8, CPU) with a filler-preserving prompt, so "um/uh" are kept with word timestamps; Silero VAD for pauses; Praat for pitch in semitones relative to the speaker. The model (~1.6 GB) downloads on the first analysis into `TALKLITH_MODEL_DIR`. A 1–3 minute answer takes roughly 20–60 s on 8 CPU cores. **Audio is never sent to an AI provider.**
2. **Content, via the language model.** Only the transcript and exercise context are sent. Interview exercises use a 10-item checklist (answers the question, one specific example, own actions, result, specific result, short setup, relevance, constructive tone, real reflection, plain language); other exercises use a 7-item general checklist. Every item quotes the transcript verbatim or is left without evidence. One prioritized fix, a 30-second drill and a rewrite follow; a second call lists claims the rewrite adds, and any addition turns it into an "example structure" instead of "your answer". Users can answer up to three fact questions to get a rewrite built only from their facts.
3. **Eye contact, on the device.** With "Measure eye contact" on, MediaPipe Face Landmarker runs in the browser, calibrates during the countdown, and sends only a summary of when the speaker looked away or down. Camera vs. centre of the screen is not distinguishable at normal webcam resolution and is not claimed.
4. **Report.** One focus for the next attempt (important content gaps first, then the clearest delivery issue, then polish), up to three timestamped moments that play the recording from that point, a verbatim transcript with fillers highlighted and clickable, delivery numbers against the speaker's own baseline (median of their last five analyses, from the third analysis on), and a comparison with the previous attempt at the same exercise, including whether last time's focus improved.

5. **Read & explain** (`/explain`). Spin a real topic (46 Wikipedia excerpts in four tracks, `content/briefings.json`), read it for five minutes, then explain it from memory to a randomly assigned listener (a smart friend, a 12-year-old or a busy manager). Because the source is known, feedback checks the main idea, which key points were covered, and any statement that contradicts or goes beyond the article (with the article's own words), plus structure, fit for the listener, an example and a clear close. Excerpts are verbatim (CC BY-SA 4.0, attributed on the reading page); AI only proposes key points, each tied to a verified quote. Rebuild with `npx tsx scripts/build-briefings.mts`.

Validation of every threshold and model choice (filler recall, VAD vs. energy thresholds, pitch robustness to noise/codec/mains hum, eye-contact accuracy on a real webcam, content checklist vs. planted flaws) is documented in the separate research folder (`research/REPORT.md`).

Without a key, recording, playback and download still work; the app states that analysis is unavailable and never fabricates a report.

### Payments with Stripe (test mode first)

1. Put a **test** key in `.env` (`STRIPE_SECRET_KEY=sk_test_...`) and run `npm run stripe:setup`. It creates the "Talklith Pro" product with a **$19.99 USD / month** price and a Customer Portal configuration (update card, invoices, cancel at period end; plan and quantity changes disabled), and prints `STRIPE_PRICE_ID` and `STRIPE_PORTAL_CONFIGURATION` for `.env`. With `--webhook-url https://your-domain/api/billing/webhook` it also creates the production webhook and prints its secret.
2. Locally, forward signed events with the Stripe CLI and copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`:

```bash
stripe listen --forward-to localhost:3000/api/billing/webhook \
  --events checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.paid,invoice.payment_failed
```

3. Test with card `4242 4242 4242 4242`, any future date and CVC.

How it behaves:
- **Upgrade** opens Stripe Checkout. On return, `/billing/success` fetches the Checkout session from Stripe, checks it belongs to the signed-in customer and activates Pro immediately from the canonical subscription; the webhook does the same independently. A forged or reused return URL cannot grant Pro.
- **Manage** opens the Customer Portal: card, invoices, cancel. Canceling keeps Pro until the end of the paid period, and Settings shows the end date with a resume option.
- **Failed renewal** (`invoice.payment_failed`, status `past_due`) pauses Pro and Settings asks the user to update the card; `invoice.paid` restores it.
- Webhooks are signature-verified, serialized with a database lock and de-duplicated by event id. Account deletion cancels the subscription.
- **US sales tax:** set `STRIPE_AUTOMATIC_TAX=true` after enabling Stripe Tax and registering where required; Checkout then collects the billing address and adds tax. Promotion codes: `STRIPE_PROMOTION_CODES=true`.
- Free gives `FREE_LIFETIME_ANALYSES` (default 2) on `FREE_QUESTION_LIMIT` questions (default 1): **one question, answered twice**, so the free experience is the practice loop itself (answer, feedback, answer again, see what changed). A Read & explain topic counts as one question. Raising `FREE_LIFETIME_ANALYSES` above 2 for local testing also lifts the question limit unless `FREE_QUESTION_LIMIT` is set. Pro gives `PRO_MONTHLY_ANALYSES` (default 30) per verified billing period. Failed or partial analyses return their credit once; deleting a session does not.
- `npm run admin:grant-pro -- email [days | --revoke]` gives an account Pro without Stripe (testers, comped customers).

### Accounts, consent and email

- Users accept the Terms and Privacy Notice **once, at sign-up** (checkbox with a short summary). The accepted version is stored (`lib/legal.ts`, `TERMS_VERSION`); bumping it shows a single re-acceptance screen to signed-in users and blocks uploads until they accept. There is no per-recording consent step; the browser's own camera/microphone permission prompt still applies.
- **Forgot password** sends a single-use link (1 hour, only its SHA-256 is stored). Changing or resetting a password signs out every other session.
- Email uses Resend when `RESEND_API_KEY` and a verified `EMAIL_FROM` are set. For local testing without email, `EMAIL_LOG_LINKS=true` prints reset links to the server log.
- **Email confirmation:** with email configured, sign-up sends a single-use link (48 hours, only its SHA-256 is stored) and analyses are refused until it is opened; users can record meanwhile and resend the link from a banner. A link already opened by a mail scanner still shows success. Without email configured (local testing) confirmation is not required; `REQUIRE_EMAIL_VERIFICATION=false` turns it off explicitly.

### Your own questions and follow-ups (Pro)

- **From a job posting:** the posting is sent to the language model, which suggests up to 6 likely questions (behavioral, role, motivation). Each must quote the posting line it comes from (checked verbatim), names not in the posting are rejected, and the posting itself is not stored.
- **Typed questions** and **follow-ups**: after an answer, "Show me the follow-up" asks for the one question an interviewer would most likely ask next, grounded in an exact quote from the answer. Pro users can practice it like any question (`/practice/q/:id`); the coach judges the answer against that prompt.
- Comparing attempts now also lists the content checks that flipped ("Now passing", "Slipped") and links to the previous attempt; Read & explain compares attempts at the same topic.

### Operations

- **Funnel:** first-party events (`lib/events.ts`): anonymous landing and sign-up page views (no cookies, no IP stored, bots skipped) with a first-touch source (`?utm_source=` or the referrer), then sign-up, email confirmed, analysis submitted (attempt number), limit reached, plan opened, checkout, subscribed. `npm run funnel:report -- --days 30`.
- **Health:** `GET /api/health` is 200 when the database answers, the worker checked in within 3 minutes and nothing has been queued for over 10 minutes; 503 otherwise. Point an uptime monitor at it.
- **Alerts:** `ALERT_WEBHOOK_URL` (Slack or Discord incoming webhook) receives analysis failures on our side, language-model errors, budget at 80%/100%, billing webhook and API errors, and backup failures, at most one per kind every 15 minutes. No user content is included.
- **Mock interview (beta):** set `MOCK_INTERVIEW_EMAILS` (comma-separated emails, or `*`) to show *Mock interview* in the sidebar for those accounts. The interviewer asks one interview question, then two follow-ups written from each answer, then gives a debrief of the whole conversation. Answers are audio only, transcribed by the worker (after any queued practice sessions), read aloud by a drawn interviewer with Gemini text-to-speech (`TTS_MODEL`, default `gemini-3.8-flash-lite-tts`; the browser's voice if it fails), recorded automatically 3 seconds after each question, and kept apart from sessions: no analysis credits, history or progress. Answers go ahead of practice analyses in the worker queue. `MOCK_FAST_TRANSCRIBE=gemini` sends each answer that gets a follow-up to Gemini, which transcribes it and writes the follow-up in one call (Whisper still measures the answer afterwards); any failure uses the local path. `npm run mock:timing` shows how long each step takes, per mode. Recordings follow `RECORDING_RETENTION_HOURS`.
- **Spend cap:** `LLM_DAILY_BUDGET_USD` (default 10) from recorded token usage and per-model prices (`LLM_PRICE_INPUT_PER_M`, `LLM_PRICE_OUTPUT_PER_M`; defaults are Gemini 3.5 Flash-Lite, $0.30/$2.50 per 1M tokens). When reached, content feedback pauses until 00:00 UTC and the analysis is returned to the allowance. Also set a Project spend cap in Google AI Studio.
- **Production:** `docker-compose.prod.yml` runs Caddy (automatic HTTPS, 25 MB request limit), app, worker, PostgreSQL and a daily `pg_dump` backup kept 14 days (`deploy/`). Step-by-step guide in Portuguese: `COMO_COLOCAR_NO_AR.md`.

## Capabilities and verification status

| Capability                         | Implementation                                                                                                                                    | Verification                                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketing, dashboard and exercises | Responsive dark design, custom geometric wordmark, locally served Manrope / Geist / Geist Mono; nine exercises across seven categories            | Desktop/mobile Chromium browser flows and screenshots                                                                                                      |
| Authentication                     | NextAuth credentials, bcrypt, one-time terms acceptance, password reset by email, sign-out everywhere on password change                         | Real browser registration/login; API ownership tests                                                                                                       |
| Recording and playback             | MediaRecorder, 30-second preparation, 3-second countdown, timer, live microphone level, camera/audio modes, local download and retry              | Chromium with synthetic capture devices; physical Safari/iOS/Android devices still need testing                                                            |
| Private upload and queue           | Consent, size limit, durable queue, owner authorization, upload progress and retention                                                            | Real PostgreSQL integration tests; simulated provider boundary                                                                                             |
| Transcription                      | Local faster-whisper large-v3-turbo with fillers kept and word timestamps; repetition-loop filter                                              | 390 human-annotated fillers: 86% time-matched recall, r = 0.91 per clip; 3-minute answers 105 of 106; real laptop recordings vs. script     |
| Speech measurements                | Silero VAD pauses, hesitation pauses inside sentences, pace while speaking, pitch variation (semitones, 75 Hz floor), personal baseline          | Controlled manipulations (pitch, tempo, pauses, noise, gain, phone, codec) and real browser recordings; see research report                   |
| Content coaching                   | Gemini or OpenAI structured output; interview/general checklists with verbatim evidence, one prioritized fix, drill, claim-checked rewrite     | Planted-flaw answers: correct priority 31 of 36 runs; claim check flagged all invented rewrites; providers mocked in automated tests          |
| Eye contact                        | Browser MediaPipe Face Landmarker, calibration during the countdown, away/down intervals; summary only leaves the device                         | Real 720p webcam: away AUC 0.99, looking down AUC 0.98; camera vs. screen centre not separable (not claimed)                                  |
| History, goals and deletion        | Persistent history, goal/focus preferences, per-session and password-confirmed account deletion                                                   | Browser preference persistence and database ownership/deletion tests                                                                                       |
| Progress                           | Sessions list, actual activity, same-question/version comparisons with flipped checks, Recharts trends; Pro gated                            | Deterministic trend/streak/version tests; no seeded user improvement                                                                                       |
| Billing                            | Verified webhooks, event deduplication, canonical status, price verification, server entitlements, portal, reservation concurrency                | Local entitlement, raw signature verification and duplicate event tests; **live Stripe Checkout/subscription lifecycle needs configured test credentials** |
| Storage                            | Private disk by default; optional private S3-compatible driver and 60-second playback URLs                                                        | Disk, owner checks, and raw media expiry in an independent worker process tested; S3 must be tested against your selected bucket                           |

The public landing-page report is an explicitly **illustrative example**, never a user's report. There are no fabricated testimonials, customer counts, endorsements or performance gains.

## What the measurements mean

- **Pace** is recognized words (fillers excluded) divided by recording duration; "while speaking" excludes pauses. There is no universal ideal rate; feedback compares you with your own recent recordings.
- **Filler words** are "um", "uh" and variants kept by the verbatim transcript. "Like", "so" and "you know" are not penalized automatically.
- **Pauses** are gaps of at least 0.5 s in detected voice activity. A pause counts as "inside a sentence" when it follows a word without punctuation and the next word does not start a new clause.
- **Pitch variation** is the standard deviation of voice pitch in semitones around the speaker's own median, so it does not depend on how high or low a voice is. "Flatter than usual" means below 78% of the speaker's own median.
- **Eye contact** is the share of time not spent looking away or down, relative to a calibration while looking at the camera.
- **Content checks** are coaching indicators with quoted evidence, not scores of the person. No overall communication score is calculated, and nothing is inferred about emotion, personality, accent or employability.

## Storage and retention

Local recordings go to `.data/recordings`, outside public assets, with private filesystem permissions and random keys. The web and worker processes must share this directory. Playback is owner-authorized with HTTP byte-range support. Default expiry is 24 hours, configurable downwards with `RECORDING_RETENTION_HOURS`; access ends at expiry and the worker sweeps every minute. Failed jobs remove raw recordings. Temporary decoding files are removed in `finally`. Transcripts/reports persist until user deletion. Provider-side retention follows its own terms.

For production S3, set `STORAGE_DRIVER=s3`, `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT`, and standard AWS credentials. Block public access; grant only required object operations; configure an independent bucket lifecycle for 24-hour media retention and a CORS policy appropriate for your exact application origin. S3 URL access is authorized first, then signed for 60 seconds. Set a lifecycle rule even when the application worker is running.

## Tests and production build

```bash
npm run typecheck
npm run lint
npm test
npm run test:python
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

Browser tests create and remove a unique test account in the local application database and use synthetic camera/microphone devices. They support configured or unconfigured analysis without submitting recordings to an AI provider. Billing must be unconfigured; use a separate local test environment for configured billing. To use an already installed Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH`. Unit and integration tests use generated media and mock the two provider boundaries (the Python audio extractor and the language model); **these tests are not evidence of live AI accuracy**. Accuracy evidence is in the research report.

## Container deployment

```bash
docker compose --profile full up --build
```

Use a Node host with FFmpeg and Python 3.11 (the Docker image includes both), a continuously running worker with at least 4 CPU cores and ~3 GB RAM for Whisper, PostgreSQL, and persistent shared storage or S3. Put HTTPS and a reverse proxy in front of the app. Enforce a **25 MiB request body ceiling before buffering** and allow enough time for upload; analysis happens asynchronously. Restrict database exposure and replace development passwords. Keep runtime secrets outside images/source. Apply the checked-in Prisma migration before app startup. Both full-compose services wait for database health and apply idempotent migrations.

This server application uses subprocesses and cannot run as a static export or a Cloudflare Sites Worker. No hosted deployment has been made. The local implementation preserves the requested Next.js/PostgreSQL stack.

## Remaining production work

- Add an operational support channel before public customer acquisition. Email confirmation and registration rate limits reduce, but do not prevent, multi-account abuse of the free analyses.
- Validate on the target host: `docker-compose.prod.yml`, HTTPS issuance, the backup script and a restore, Stripe's full test-mode lifecycle and the selected S3 provider. Caddy's proxying, health check and 413 on oversized uploads were tested locally against the app.
- Run representative speech, accent, accessibility, noise, lighting, and mobile-device evaluations; calibrate human/LLM rubric agreement before making performance claims.
- Replace the MVP legal notices with operating-business identity, contact information, refund policy, vendor/backup retention terms and jurisdiction-specific review.
- Tune the monthly allowance and the daily budget from measured inference costs (`funnel:report` shows the estimate), and review model/version changes.

See [RESEARCH.md](RESEARCH.md) for the source and license comparison and [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries, data model and pipeline behavior. No claim of legal compliance, psychological inference, or guaranteed communication improvement is made.
