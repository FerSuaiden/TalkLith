import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
const provider = vi.hoisted(() => ({ transcribe: vi.fn(), content: vi.fn() }));
vi.mock('openai', () => ({
  default: class {
    audio = { transcriptions: { create: provider.transcribe } };
    responses = { parse: provider.content };
  },
}));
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
  process.env.OPENAI_API_KEY = 'test-only-mocked-provider';
  process.env.NEXTAUTH_URL = 'http://localhost:3000';
  db = (await import('@/lib/db')).db;
  const a = await db.user.create({
    data: {
      email: 'a-' + randomUUID() + '@test.example',
      name: 'Test A',
      passwordHash: 'test-only',
    },
  });
  userId = a.id;
  auth.id = userId;
  const b = await db.user.create({
    data: {
      email: 'b-' + randomUUID() + '@test.example',
      name: 'Test B',
      passwordHash: 'test-only',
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
  provider.transcribe.mockReset();
  provider.content.mockReset();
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
  it('persists actual media metrics and validates provider evidence', async () => {
    const session = await queued();
    const transcript =
      'I led a product project and wrote the proposal. Our team delivered it on time.';
    provider.transcribe.mockResolvedValue({ text: transcript });
    provider.content.mockResolvedValue({
      status: 'completed',
      output_parsed: {
        summary: 'A clear example.',
        rubric: [
          {
            dimension: 'Structure',
            score: 3,
            reason: 'A sequence is present.',
            evidence: 'I led a product project',
          },
        ],
        strengths: [],
        recommendations: [
          {
            title: 'Add context',
            observation: 'You named a project.',
            why: 'Context helps listeners.',
            practice: 'Describe the project in one sentence.',
            evidence: 'I led a product project',
            alternative: null,
          },
          {
            title: 'Invented',
            observation: 'Ignored',
            why: 'Ignored',
            practice: 'Ignored',
            evidence: 'This never happened',
            alternative: null,
          },
        ],
      },
    });
    const { processSession } = await import('@/analysis/pipeline');
    await processSession(session.id);
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.status).toBe('completed');
    expect(saved.duration).toBeCloseTo(5, 1);
    const report = saved.report as unknown as {
      audio: { wordCount: number };
      content: { recommendations: unknown[] };
    };
    expect(report.audio.wordCount).toBe(15);
    expect(report.content.recommendations).toHaveLength(1);
    expect(provider.transcribe).toHaveBeenCalledOnce();
  });
  it('returns the credit for partial content-provider failure without inventing feedback', async () => {
    const session = await queued();
    provider.transcribe.mockResolvedValue({
      text: 'This is a short practice response with an example.',
    });
    provider.content.mockRejectedValue(new Error('Provider unavailable'));
    const { processSession } = await import('@/analysis/pipeline');
    await processSession(session.id);
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.status).toBe('partial');
    expect((saved.report as { content: unknown }).content).toBeNull();
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(0);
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
  it('does not create a session or reserve credit without explicit processing consent', async () => {
    const { POST } = await import('@/app/api/sessions/route');
    expect((await POST(await uploadRequest(false))).status).toBe(400);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    expect(await db.usageBucket.count({ where: { userId } })).toBe(0);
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
      env: { ...process.env, OPENAI_API_KEY: '' },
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
      env: { ...process.env, OPENAI_API_KEY: '' },
      timeout: 25000,
    });
    const saved = await db.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(saved.storageKey).toBeNull();
    expect(saved.report).toEqual({ testOnly: true });
    expect((await db.usageBucket.findFirstOrThrow({ where: { userId } })).used).toBe(1);
    await expect(readRecording(data.storageKey)).rejects.toThrow();
  });
});
