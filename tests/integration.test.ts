import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
// provider boundaries: the Python audio extractor and the language model are mocked; ffmpeg and Postgres are real
const provider = vi.hoisted(() => ({ features: vi.fn(), llm: vi.fn() }));
vi.mock('@/analysis/audio-features', () => ({ extractAudioFeatures: provider.features }));
vi.mock('@/lib/llm', () => ({ generateStructured: provider.llm }));
function featuresFor(text: string, duration = 5) {
  const words = text.split(' ').map((w, i) => ({ w, t0: 0.2 + i * 0.3, t1: 0.45 + i * 0.3, p: 0.9, filler: /^u[hm]+,?$/i.test(w) }));
  return { version: 1, duration, words, speech: [[0.1, duration - 0.1]], pitch: null, timing: {}, engine: {} };
}
let db: PrismaClient;
let userId: string;
let secondUserId: string;
let dir: string;
const auth = vi.hoisted(() => ({ id: '' }));
vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    const { db } = await import('@/lib/db');
    return db.user.findUniqueOrThrow({ where: { id: auth.id } });
  },
}));
beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_test'))
    throw new Error('Set TEST_DATABASE_URL to a dedicated database ending in _test.');
  process.env.DATABASE_URL = url;
  process.env.GEMINI_API_KEY = 'test-only-mocked-provider';
  process.env.NEXTAUTH_URL = 'http://localhost:3000';
  db = (await import('@/lib/db')).db;
  const a = await db.user.create({
    data: {
      email: 'a-' + randomUUID() + '@test.example',
      name: 'Test A',
      passwordHash: 'test-only',
      termsAcceptedAt: new Date(),
      termsVersion: (await import('@/lib/legal')).TERMS_VERSION,
    },
  });
  userId = a.id;
  auth.id = userId;
  const b = await db.user.create({
    data: {
      email: 'b-' + randomUUID() + '@test.example',
      name: 'Test B',
      passwordHash: 'test-only',
      termsAcceptedAt: new Date(),
      termsVersion: (await import('@/lib/legal')).TERMS_VERSION,
    },
  });
  secondUserId = b.id;
  dir = await mkdtemp(path.join(tmpdir(), 'talklith-integration-'));
  process.env.STORAGE_PATH = path.join(dir, 'storage');
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=5',
    '-y',
    path.join(dir, 'input.wav'),
  ]);
});
beforeEach(async () => {
  await db.session.deleteMany({ where: { userId: { in: [userId, secondUserId] } } });
  await db.usageBucket.deleteMany({ where: { userId: { in: [userId, secondUserId] } } });
  auth.id = userId;
  provider.features.mockReset();
  provider.llm.mockReset();
});
afterAll(async () => {
  if (db) {
    await db.session.deleteMany({ where: { userId: { in: [userId, secondUserId] } } });
    await db.user.deleteMany({ where: { id: { in: [userId, secondUserId] } } });
    await db.$disconnect();
  }
  if (dir) await rm(dir, { recursive: true, force: true });
});
const input = () => ({
  exerciseId: 'tell-your-story',
  mimeType: 'audio/wav',
  audioOnly: true,
  expiresAt: new Date(Date.now() + 3600000),
  storageKey: randomUUID() + '.wav',
});
describe('PostgreSQL allowance and ownership', () => {
  it('allows exactly two concurrent free submissions', async () => {
    const { reserveSession } = await import('@/lib/entitlement');
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () => reserveSession(userId, input())),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(2);
  });
  it('releases a failed reservation exactly once', async () => {
    const { reserveSession, failSession } = await import('@/lib/entitlement');
    const session = await reserveSession(userId, input());
    await Promise.all([failSession(session.id, 'Failed'), failSession(session.id, 'Failed again')]);
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(0);
  });
  it('keeps completed usage after a user deletes the report', async () => {
    const { reserveSession } = await import('@/lib/entitlement');
    const session = await reserveSession(userId, input());
    await db.session.update({
      where: { id: session.id },
      data: { status: 'completed', storageKey: null },
    });
    const { DELETE } = await import('@/app/api/sessions/[id]/route');
    const response = await DELETE(
      new Request('http://localhost:3000/api/sessions/' + session.id, {
        method: 'DELETE',
        headers: { origin: 'http://localhost:3000' },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    expect(response.status).toBe(200);
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(1);
  });
  it('denies another user access to reports, playback and deletion', async () => {
    const { reserveSession } = await import('@/lib/entitlement');
    const session = await reserveSession(userId, input());
    auth.id = secondUserId;
    const route = await import('@/app/api/sessions/[id]/route');
    const media = await import('@/app/api/sessions/[id]/media/route');
    const params = { params: Promise.resolve({ id: session.id }) };
    expect((await route.GET(new Request('http://localhost:3000'), params)).status).toBe(404);
    expect((await media.GET(new Request('http://localhost:3000'), params)).status).toBe(404);
    expect(
      (
        await route.DELETE(
          new Request('http://localhost:3000', {
            method: 'DELETE',
            headers: { origin: 'http://localhost:3000' },
          }),
          params,
        )
      ).status,
    ).toBe(404);
  });
  it('rejects forged origin mutations and Pro-only exercises', async () => {
    const { reserveSession } = await import('@/lib/entitlement');
    await expect(
      reserveSession(userId, { ...input(), exerciseId: 'why-this-role' }),
    ).rejects.toThrow('included with Pro');
    const { PATCH } = await import('@/app/api/account/route');
    const res = await PATCH(
      new Request('http://localhost:3000/api/account', {
        method: 'PATCH',
        headers: { origin: 'https://attacker.example', 'Content-Type': 'application/json' },
        body: '{}',
      }),
    );
    expect(res.status).toBe(403);
  });
});
describe('pipeline using real media and a test-only mocked provider', () => {
  async function queued() {
    const { reserveSession } = await import('@/lib/entitlement');
    const { storeRecording } = await import('@/lib/storage');
    const data = input();
    await storeRecording(
      data.storageKey,
      await readFile(path.join(dir, 'input.wav')),
      data.mimeType,
    );
    const session = await reserveSession(userId, data);
    await db.session.update({
      where: { id: session.id },
      data: { status: 'processing', leaseAt: new Date() },
    });
    return session;
  }
  it('persists measured delivery, verified content evidence and the report version', async () => {
    const session = await queued();
    const transcript = 'I led a product project and wrote the proposal. Our team delivered it on time.';
    provider.features.mockResolvedValue(featuresFor(transcript));
    provider.llm
      .mockResolvedValueOnce({
        summary: 'A clear example.',
        checks: [
          { check: 'personal_ownership', basis: 'I led a product project', status: 'pass', note: 'Clear role; add what you decided.', could_be_stronger: true },
          { check: 'result_specific', basis: 'Our team delivered it on time.', status: 'fail', note: 'Vague result.', could_be_stronger: false },
        ],
        quotes: [
          { check: 'personal_ownership', words: 'I led a product project' },
          { check: 'result_specific', words: 'This never happened' },
        ],
        top_fix: { check: 'result_specific', title: 'Quantify the result', what_to_change: 'Add a number.', why_it_matters: 'Proof.', drill: 'Say it again with a number.', rewrite: 'We delivered it on time, [number] days early.' },
        fact_questions: ['How early did you deliver?'],
        strengths: [],
      })
      .mockResolvedValueOnce({ unsupported_claims: [] });
    const { processSession } = await import('@/analysis/pipeline');
    await processSession(session.id);
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.status).toBe('completed');
    expect(saved.analysisVersion).toBe('2.0');
    expect(saved.duration).toBeCloseTo(5, 1);
    const report = saved.report as unknown as {
      version: string;
      delivery: { wordCount: number };
      content: { checks: { check: string; evidence: string }[]; topFix: { rewriteKind: string } };
      focus: { key: string };
    };
    expect(report.version).toBe('2.0');
    expect(report.delivery.wordCount).toBe(15);
    expect(report.content.checks.find((c) => c.check === 'personal_ownership')).toMatchObject({
      status: 'partial', evidence: 'I led a product project',
    });
    expect(report.content.checks.find((c) => c.check === 'result_specific')?.evidence).toBe('');
    expect(report.content.topFix.rewriteKind).toBe('your_answer_improved');
    expect(report.focus.key).toBe('result_specific');
    expect(provider.features).toHaveBeenCalledOnce();
  });
  it('returns the credit for partial content-provider failure without inventing feedback', async () => {
    const session = await queued();
    provider.features.mockResolvedValue(featuresFor('This is a short practice response with an example.'));
    provider.llm.mockRejectedValue(new Error('Provider unavailable'));
    const { processSession } = await import('@/analysis/pipeline');
    await processSession(session.id);
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.status).toBe('partial');
    expect((saved.report as { content: unknown }).content).toBeNull();
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(0);
  });
  it('checks a Read & explain session against its source and focuses on the inaccuracy', async () => {
    const session = await queued();
    await db.session.update({ where: { id: session.id }, data: { exerciseId: 'read-and-explain', briefing: { id: 'base-rate-fallacy', audience: 'kid' } } });
    const transcript = 'The base rate fallacy was discovered by Einstein. People ignore how common something is when they judge a test.';
    provider.features.mockResolvedValue(featuresFor(transcript, 8));
    provider.llm.mockResolvedValueOnce({
      summary: 'One invented fact.',
      main_idea: { status: 'captured', evidence: 'People ignore how common something is', note: 'Clear.' },
      key_points: [],
      inaccuracies: [{ said: 'The base rate fallacy was discovered by Einstein.', issue: 'Not in the article.', source_quote: '' }],
      checks: [],
      top_fix: { check: 'accuracy', title: 'Stick to the article', what_to_change: 'Drop claims the article does not make.', why_it_matters: 'Accuracy first.', drill: 'Explain it again using only the article.' },
      strengths: [],
    });
    const { processSession } = await import('@/analysis/pipeline');
    await processSession(session.id);
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    const report = saved.report as unknown as { kind: string; briefing: { id: string; audience: string }; explain: { inaccuracies: unknown[] }; content: unknown; focus: { key: string } };
    expect(saved.status).toBe('completed');
    expect(report.kind).toBe('explanation');
    expect(report.briefing).toMatchObject({ id: 'base-rate-fallacy', audience: 'kid' });
    expect(report.explain.inaccuracies).toHaveLength(1);
    expect(report.content).toBeNull();
    expect(report.focus.key).toBe('explain_accuracy');
  });
  it('rejects a recording without enough recognizable speech', async () => {
    const session = await queued();
    provider.features.mockResolvedValue(featuresFor('Um, uh.'));
    const { processSession } = await import('@/analysis/pipeline');
    await expect(processSession(session.id)).rejects.toThrow('enough speech');
  });
});

describe('upload consent and durable queue', () => {
  async function uploadRequest(consent: boolean) {
    const recording = await readFile(path.join(dir, 'input.wav'));
    const form = new FormData();
    form.append('recording', new File([recording], 'recording.wav', { type: 'audio/wav' }));
    form.append('exerciseId', 'tell-your-story');
    form.append('audioOnly', 'true');
    if (consent) form.append('consent', 'true');
    return new Request('http://localhost:3000/api/sessions', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        'content-length': String(recording.length + 2048),
      },
      body: form,
    });
  }
  it('does not create a session or reserve credit for an account that has not accepted the current terms', async () => {
    const { POST } = await import('@/app/api/sessions/route');
    const { TERMS_VERSION } = await import('@/lib/legal');
    await db.user.update({ where: { id: userId }, data: { termsVersion: '2020-01-01' } });
    expect((await POST(await uploadRequest(true))).status).toBe(403);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    expect(await db.usageBucket.count({ where: { userId } })).toBe(0);
    // accepting once (the re-acceptance screen) unlocks uploads; no per-upload checkbox is needed
    const { POST: accept } = await import('@/app/api/account/consent/route');
    const r = await accept(new Request('http://localhost:3000/api/account/consent', { method: 'POST', headers: { origin: 'http://localhost:3000' }, body: JSON.stringify({ version: TERMS_VERSION }) }));
    expect(r.status).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).termsVersion).toBe(TERMS_VERSION);
    expect((await POST(await uploadRequest(false))).status).toBe(202);
    await db.session.deleteMany({ where: { userId } });
    await db.usageBucket.deleteMany({ where: { userId } });
  });
  it('requires a valid reading and listener for Read & explain uploads', async () => {
    const { POST } = await import('@/app/api/sessions/route');
    const make = async (fields: Record<string, string>) => {
      const recording = await readFile(path.join(dir, 'input.wav'));
      const form = new FormData();
      form.append('recording', new File([recording], 'recording.wav', { type: 'audio/wav' }));
      form.append('exerciseId', 'read-and-explain');
      form.append('audioOnly', 'true');
      form.append('consent', 'true');
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      return new Request('http://localhost:3000/api/sessions', { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-length': String(recording.length + 2048) }, body: form });
    };
    expect((await POST(await make({ briefingId: 'not-a-topic', audience: 'kid' }))).status).toBe(400);
    const ok = await POST(await make({ briefingId: 'network-effect', audience: 'manager' }));
    expect(ok.status).toBe(202);
    const { id } = await ok.json();
    expect((await db.session.findUniqueOrThrow({ where: { id } })).briefing).toEqual({ id: 'network-effect', audience: 'manager' });
  });
  it('stores a real file before making its job available to the worker', async () => {
    const { POST } = await import('@/app/api/sessions/route');
    const result = await POST(await uploadRequest(true));
    expect(result.status).toBe(202);
    const { id } = await result.json();
    const session = await db.session.findUniqueOrThrow({ where: { id } });
    expect(session.status).toBe('queued');
    const { readRecording } = await import('@/lib/storage');
    expect((await readRecording(session.storageKey!)).length).toBeGreaterThan(1000);
  });
});

describe('Stripe webhook signature and replay protection (no external requests)', () => {
  it('rejects unsigned events and records a valid event only once', async () => {
    const Stripe = (await import('stripe')).default;
    const client = new Stripe('sk_test_local_signature_only');
    const secret = 'whsec_local_signature_only';
    process.env.STRIPE_SECRET_KEY = 'sk_test_local_signature_only';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    const id = 'evt_test_' + randomUUID();
    const payload = JSON.stringify({
      id,
      object: 'event',
      type: 'test.ignored',
      data: { object: {} },
      created: Math.floor(Date.now() / 1000),
    });
    const { POST } = await import('@/app/api/billing/webhook/route');
    const request = (signature?: string) =>
      new Request('http://localhost:3000/api/billing/webhook', {
        method: 'POST',
        body: payload,
        headers: signature ? { 'stripe-signature': signature } : {},
      });
    expect((await POST(request())).status).toBe(400);
    const signature = client.webhooks.generateTestHeaderString({ payload, secret });
    expect((await POST(request(signature))).status).toBe(200);
    expect((await POST(request(signature))).status).toBe(200);
    expect(await db.billingEvent.count({ where: { id } })).toBe(1);
    await db.billingEvent.delete({ where: { id } });
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });
});

describe('accounts: sign-up consent, password reset and session invalidation', () => {
  const req = (url: string, body: unknown) =>
    new Request('http://localhost:3000' + url, { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  it('requires accepting the terms at sign-up and records the version', async () => {
    const { POST } = await import('@/app/api/register/route');
    const { TERMS_VERSION } = await import('@/lib/legal');
    const email = 'new-' + randomUUID() + '@test.example';
    expect((await POST(req('/api/register', { email, name: 'New User', password: 'long-password-1' }))).status).toBe(400);
    expect((await POST(req('/api/register', { email, name: 'New User', password: 'long-password-1', acceptTerms: true }))).status).toBe(201);
    const u = await db.user.findUniqueOrThrow({ where: { email } });
    expect(u.termsVersion).toBe(TERMS_VERSION);
    expect(u.termsAcceptedAt).toBeInstanceOf(Date);
    await db.user.delete({ where: { id: u.id } });
  });
  it('resets a password once with an emailed link, signs out old sessions and rejects reuse', async () => {
    const { hash, compare } = await import('bcryptjs');
    const email = 'reset-' + randomUUID() + '@test.example';
    const u = await db.user.create({ data: { email, name: 'Reset Me', passwordHash: await hash('old-password-1', 4) } });
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((m: string) => void logs.push(String(m)));
    const { POST: forgot } = await import('@/app/api/password/forgot/route');
    expect((await forgot(req('/api/password/forgot', { email: 'nobody-' + randomUUID() + '@test.example' }))).status).toBe(200);
    expect(logs).toHaveLength(0); // unknown accounts get the same answer and no email
    expect((await forgot(req('/api/password/forgot', { email }))).status).toBe(200);
    spy.mockRestore();
    const token = /reset-password\?token=([\w-]+)/.exec(logs.join('\n'))?.[1];
    expect(token).toBeTruthy();
    expect(await db.passwordReset.count({ where: { userId: u.id } })).toBe(1);
    const { POST: reset } = await import('@/app/api/password/reset/route');
    expect((await reset(req('/api/password/reset', { token: 'x'.repeat(43), password: 'new-password-1' }))).status).toBe(400);
    expect((await reset(req('/api/password/reset', { token, password: 'new-password-1' }))).status).toBe(200);
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await compare('new-password-1', after.passwordHash)).toBe(true);
    expect(after.sessionVersion).toBe(1);
    expect((await reset(req('/api/password/reset', { token, password: 'another-pass-1' }))).status).toBe(400);
    await db.passwordReset.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(0) } });
    await db.user.delete({ where: { id: u.id } });
  });
});

describe('independent worker and media retention', () => {
  it('claims a silent recording, rejects it before inference, returns credit and deletes the raw file', async () => {
    const file = path.join(dir, 'silence.wav');
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=r=16000:cl=mono',
      '-t',
      '5',
      '-y',
      file,
    ]);
    const { reserveSession } = await import('@/lib/entitlement');
    const { storeRecording, readRecording } = await import('@/lib/storage');
    const data = input();
    await storeRecording(data.storageKey, await readFile(file), 'audio/wav');
    const session = await reserveSession(userId, data);
    await db.session.update({ where: { id: session.id }, data: { status: 'queued' } });
    execFileSync('node_modules/.bin/tsx', ['scripts/worker.ts', '--once'], {
      env: { ...process.env, OPENAI_API_KEY: '', GEMINI_API_KEY: '' },
      timeout: 25000,
    });
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.status).toBe('failed');
    expect(saved.error).toContain('audible sound');
    expect(saved.storageKey).toBeNull();
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(0);
    await expect(readRecording(data.storageKey)).rejects.toThrow();
  });
  it('expires raw media while preserving the completed report and consumed allowance', async () => {
    const { reserveSession } = await import('@/lib/entitlement');
    const { storeRecording, readRecording } = await import('@/lib/storage');
    const data = { ...input(), expiresAt: new Date(Date.now() - 1000) };
    await storeRecording(data.storageKey, await readFile(path.join(dir, 'input.wav')), 'audio/wav');
    const session = await reserveSession(userId, data);
    await db.session.update({
      where: { id: session.id },
      data: { status: 'completed', report: { testOnly: true } },
    });
    execFileSync('node_modules/.bin/tsx', ['scripts/worker.ts', '--once'], {
      env: { ...process.env, OPENAI_API_KEY: '', GEMINI_API_KEY: '' },
      timeout: 25000,
    });
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.storageKey).toBeNull();
    expect(saved.report).toEqual({ testOnly: true });
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(1);
    await expect(readRecording(data.storageKey)).rejects.toThrow();
  });
});

describe('free plan: one question, answered twice', () => {
  it('lets a free user retry the chosen question but not start another, and counts a Read & explain topic as a question', async () => {
    const { reserveSession, LimitError } = await import('@/lib/entitlement');
    const first = await reserveSession(userId, input());
    await db.session.update({ where: { id: first.id }, data: { status: 'completed' } });
    const other = reserveSession(userId, { ...input(), exerciseId: 'a-challenge-you-solved' });
    await expect(other).rejects.toBeInstanceOf(LimitError);
    await expect(other).rejects.toMatchObject({ reason: 'question' });
    await expect(reserveSession(userId, { ...input(), exerciseId: 'read-and-explain', briefing: { id: 'network-effect', audience: 'kid' } })).rejects.toMatchObject({ reason: 'question' });
    // the retry of the same question is the second free analysis
    await expect(reserveSession(userId, input())).resolves.toBeTruthy();
    await expect(reserveSession(userId, input())).rejects.toMatchObject({ reason: 'analyses' });
  });
  it('does not count a refunded attempt against the question', async () => {
    const { reserveSession, failSession } = await import('@/lib/entitlement');
    const s = await reserveSession(userId, input());
    await failSession(s.id, 'Failed');
    await expect(reserveSession(userId, { ...input(), exerciseId: 'a-challenge-you-solved' })).resolves.toBeTruthy();
  });
  it('lifts the question limit when free analyses are raised for testing', async () => {
    process.env.FREE_LIFETIME_ANALYSES = '100';
    try {
      const { reserveSession } = await import('@/lib/entitlement');
      await reserveSession(userId, input());
      await expect(reserveSession(userId, { ...input(), exerciseId: 'a-challenge-you-solved' })).resolves.toBeTruthy();
    } finally {
      delete process.env.FREE_LIFETIME_ANALYSES;
    }
  });
});

describe('email confirmation, funnel events, spend cap and health', () => {
  const json = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    new Request('http://localhost:3000' + url, { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  it('emails a link at sign-up, refuses analyses until it is opened, and tolerates a second open', async () => {
    const sent: { to: string[]; text: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      if (String(url).includes('api.resend.com')) sent.push(JSON.parse(init.body));
      return new Response('{}', { status: 200 });
    });
    process.env.RESEND_API_KEY = 'test-only';
    const email = 'verify-' + randomUUID() + '@test.example';
    try {
      const { POST: register } = await import('@/app/api/register/route');
      expect((await register(json('/api/register', { email, name: 'Verify Me', password: 'long-password-1', acceptTerms: true, source: 'utm:newsletter' }))).status).toBe(201);
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      expect(user.emailVerifiedAt).toBeNull();
      expect(sent).toHaveLength(1);
      expect(await db.event.findFirst({ where: { userId: user.id, name: 'signup' } })).toMatchObject({ props: { source: 'utm:newsletter' } });
      // upload is refused before confirmation, and no credit is reserved
      auth.id = user.id;
      const recording = await readFile(path.join(dir, 'input.wav'));
      const upload = () => {
        const form = new FormData();
        form.append('recording', new File([recording], 'recording.wav', { type: 'audio/wav' }));
        form.append('exerciseId', 'tell-your-story');
        form.append('audioOnly', 'true');
        return new Request('http://localhost:3000/api/sessions', { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-length': String(recording.length + 2048) }, body: form });
      };
      const { POST } = await import('@/app/api/sessions/route');
      const refused = await POST(upload());
      expect(refused.status).toBe(403);
      expect((await refused.json()).error).toContain('Confirm your email');
      expect(await db.usageBucket.count({ where: { userId: user.id } })).toBe(0);
      const token = /verify-email\?token=([\w-]+)/.exec(sent[0].text)?.[1];
      const { confirmEmail } = await import('@/lib/email-verification');
      expect(await confirmEmail('x'.repeat(43))).toBe('invalid');
      expect(await confirmEmail(token!)).toBe('confirmed');
      expect(await confirmEmail(token!)).toBe('already'); // a mail scanner opened it first
      expect(await db.event.count({ where: { userId: user.id, name: 'email_verified' } })).toBe(1);
      const accepted = await POST(upload());
      expect(accepted.status).toBe(202);
      expect(await db.event.findFirst({ where: { userId: user.id, name: 'analysis_submitted' } })).toMatchObject({ props: { question: 'tell-your-story', attempt: 1, plan: 'free' } });
      // a free user trying a second question is recorded as a limit, for the funnel
      const form = new FormData();
      form.append('recording', new File([recording], 'recording.wav', { type: 'audio/wav' }));
      form.append('exerciseId', 'a-challenge-you-solved');
      form.append('audioOnly', 'true');
      const second = await POST(new Request('http://localhost:3000/api/sessions', { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-length': String(recording.length + 2048) }, body: form }));
      expect(second.status).toBe(403);
      expect(await db.event.findFirst({ where: { userId: user.id, name: 'limit_reached' } })).toMatchObject({ props: { reason: 'question' } });
    } finally {
      delete process.env.RESEND_API_KEY;
      vi.unstubAllGlobals();
      auth.id = userId;
      await db.session.deleteMany({ where: { user: { email } } });
      await db.user.deleteMany({ where: { email } });
    }
  });
  it('stops language-model calls once the daily budget estimate is reached', async () => {
    const { recordUsage, assertBudget, BudgetError, utcDay } = await import('@/lib/llm-budget');
    await db.llmUsage.deleteMany({ where: { day: utcDay() } });
    process.env.LLM_DAILY_BUDGET_USD = '0.01';
    try {
      await expect(assertBudget()).resolves.toBeUndefined();
      await recordUsage(10000, 4000); // about 1.3 cents
      expect((await db.llmUsage.findUniqueOrThrow({ where: { day: utcDay() } })).calls).toBe(1);
      await expect(assertBudget()).rejects.toBeInstanceOf(BudgetError);
    } finally {
      delete process.env.LLM_DAILY_BUDGET_USD;
      await db.llmUsage.deleteMany({ where: { day: utcDay() } });
    }
  });
  it('reports health from the database, the worker heartbeat and the queue', async () => {
    const { GET } = await import('@/app/api/health/route');
    await db.heartbeat.deleteMany({ where: { name: 'worker' } });
    expect((await GET()).status).toBe(503);
    await db.heartbeat.create({ data: { name: 'worker', at: new Date() } });
    const ok = await GET();
    expect(ok.status).toBe(200);
    expect((await ok.json()).checks).toEqual({ database: true, worker: true, queue: true });
    await db.heartbeat.deleteMany({ where: { name: 'worker' } });
  });
  it('counts anonymous page views, skipping bots and foreign origins', async () => {
    const { POST } = await import('@/app/api/events/route');
    const before = await db.event.count({ where: { name: 'landing_view' } });
    expect((await POST(json('/api/events', { name: 'landing_view', source: 'google' }, { 'user-agent': 'Mozilla/5.0 Chrome/140' }))).status).toBe(200);
    expect((await POST(json('/api/events', { name: 'landing_view' }, { 'user-agent': 'Googlebot/2.1' }))).status).toBe(200);
    expect((await POST(json('/api/events', { name: 'signup' }, { 'user-agent': 'Mozilla/5.0' }))).status).toBe(400);
    const forged = new Request('http://localhost:3000/api/events', { method: 'POST', headers: { origin: 'https://attacker.example', 'user-agent': 'Mozilla/5.0' }, body: '{"name":"landing_view"}' });
    expect((await POST(forged)).status).toBe(403);
    expect(await db.event.count({ where: { name: 'landing_view' } })).toBe(before + 1);
    await db.event.deleteMany({ where: { name: 'landing_view', userId: null } });
  });
});

describe('own questions and follow-ups (Pro)', () => {
  const json = (url: string, body: unknown, method = 'POST') =>
    new Request('http://localhost:3000' + url, { method, headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: method === 'DELETE' ? undefined : JSON.stringify(body) });
  const makePro = (id: string) =>
    db.user.update({ where: { id }, data: { subscriptionStatus: 'active', periodStart: new Date(Date.now() - 1000), periodEnd: new Date(Date.now() + 86400000) } });
  const makeFree = (id: string) => db.user.update({ where: { id }, data: { subscriptionStatus: 'free', periodStart: null, periodEnd: null } });
  it('keeps own questions Pro-only and private, and analyzes an answer against the question', async () => {
    const { POST: add } = await import('@/app/api/questions/route');
    expect((await add(json('/api/questions', { prompt: 'Why should we hire you over other candidates?' }))).status).toBe(403);
    await makePro(userId);
    try {
      const created = await add(json('/api/questions', { prompt: 'Why should we hire you over other candidates?' }));
      expect(created.status).toBe(201);
      const { id } = await created.json();
      // another user can neither use nor delete it
      auth.id = secondUserId;
      await makePro(secondUserId);
      const recording = await readFile(path.join(dir, 'input.wav'));
      const upload = (questionId: string) => {
        const form = new FormData();
        form.append('recording', new File([recording], 'recording.wav', { type: 'audio/wav' }));
        form.append('exerciseId', 'tell-your-story');
        form.append('customQuestionId', questionId);
        form.append('audioOnly', 'true');
        return new Request('http://localhost:3000/api/sessions', { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-length': String(recording.length + 2048) }, body: form });
      };
      const { POST } = await import('@/app/api/sessions/route');
      expect((await POST(upload(id))).status).toBe(400);
      const { DELETE } = await import('@/app/api/questions/[id]/route');
      expect((await DELETE(json('/api/questions/' + id, null, 'DELETE'), { params: Promise.resolve({ id }) })).status).toBe(404);
      auth.id = userId;
      const ok = await POST(upload(id));
      expect(ok.status).toBe(202);
      const session = await db.session.findUniqueOrThrow({ where: { id: (await ok.json()).id } });
      expect(session).toMatchObject({ exerciseId: 'your-question', customQuestionId: id });
      // the pipeline coaches against the user's question, not the built-in placeholder
      provider.features.mockResolvedValue(featuresFor('I would bring five years of onboarding experience and I cut setup time by half at my last job'));
      provider.llm.mockImplementation(async ({ name, user }: { name: string; user: string }) => {
        if (name === 'communication_coaching') {
          expect(JSON.parse(user).prompt).toBe('Why should we hire you over other candidates?');
          return { summary: 'Clear.', checks: [], quotes: [], top_fix: { check: 'polish', title: 'Polish', what_to_change: 'x', why_it_matters: 'y', drill: 'z', rewrite: '' }, fact_questions: [], strengths: [] };
        }
        return { unsupported_claims: [] };
      });
      await db.session.update({ where: { id: session.id }, data: { status: 'processing' } });
      const { processSession } = await import('@/analysis/pipeline');
      await processSession(session.id);
      expect((await db.session.findUniqueOrThrow({ where: { id: session.id } })).status).toBe('completed');
      // a follow-up is generated once, grounded in the answer, and saved as a question to practice
      const { POST: followUp } = await import('@/app/api/sessions/[id]/follow-up/route');
      provider.llm.mockReset();
      provider.llm.mockResolvedValue({ question: 'How did you cut setup time by half?', basis: 'I cut setup time by half', why: 'They want the how.' });
      const params = { params: Promise.resolve({ id: session.id }) };
      const f1 = await (await followUp(json('/api/sessions/' + session.id + '/follow-up', {}), params)).json();
      expect(f1.followUp).toMatchObject({ question: 'How did you cut setup time by half?', basis: 'I cut setup time by half' });
      expect(f1.followUp.questionId).toBeTruthy();
      const f2 = await (await followUp(json('/api/sessions/' + session.id + '/follow-up', {}), params)).json();
      expect(f2.followUp.questionId).toBe(f1.followUp.questionId);
      expect(provider.llm).toHaveBeenCalledTimes(1);
      expect(await db.customQuestion.count({ where: { userId, source: 'follow_up' } })).toBe(1);
      // deleting the question keeps the report
      expect((await DELETE(json('/api/questions/' + id, null, 'DELETE'), { params: Promise.resolve({ id }) })).status).toBe(200);
      expect((await db.session.findUniqueOrThrow({ where: { id: session.id } })).customQuestionId).toBeNull();
    } finally {
      auth.id = userId;
      await makeFree(userId);
      await makeFree(secondUserId);
      await db.customQuestion.deleteMany({ where: { userId: { in: [userId, secondUserId] } } });
    }
  });
});
