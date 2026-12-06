import { afterEach, describe, expect, it } from 'vitest';
import { freeOffer, freeQuestionLimit } from '@/lib/config';
import { canAnswer, questionKey } from '@/lib/entitlement';
import { cleanSource, normalizeSource } from '@/lib/source';
import { estimateCostMicros } from '@/lib/llm-budget';

const saved = { ...process.env };
afterEach(() => {
  for (const k of ['FREE_LIFETIME_ANALYSES', 'FREE_QUESTION_LIMIT', 'LLM_PRICE_INPUT_PER_M', 'LLM_PRICE_OUTPUT_PER_M'])
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
});

describe('free plan: one question, answered twice', () => {
  it('defaults to one question and describes it in plain words', () => {
    delete process.env.FREE_LIFETIME_ANALYSES;
    delete process.env.FREE_QUESTION_LIMIT;
    expect(freeQuestionLimit()).toBe(1);
    expect(freeOffer().short).toBe('one question, answered twice');
  });
  it('lifts the question limit when free analyses are raised for local testing, unless set explicitly', () => {
    process.env.FREE_LIFETIME_ANALYSES = '100';
    delete process.env.FREE_QUESTION_LIMIT;
    expect(freeQuestionLimit()).toBe(100);
    expect(freeOffer().short).toBe('100 free analyses');
    process.env.FREE_QUESTION_LIMIT = '1';
    expect(freeQuestionLimit()).toBe(1);
    expect(freeOffer().short).toBe('one question, answered up to 100 times');
  });
  it('treats each Read & explain topic as its own question', () => {
    expect(questionKey({ exerciseId: 'tell-your-story' })).toBe('tell-your-story');
    expect(questionKey({ exerciseId: 'read-and-explain', briefing: { id: 'network-effect', audience: 'kid' } })).toBe('explain:network-effect');
  });
  it('allows the chosen question again and nothing new once the limit is used', () => {
    const plan = { pro: false, questions: ['tell-your-story'], questionLimit: 1 };
    expect(canAnswer(plan, 'tell-your-story')).toBe(true);
    expect(canAnswer(plan, 'a-challenge-you-solved')).toBe(false);
    expect(canAnswer({ ...plan, questions: [] }, 'a-challenge-you-solved')).toBe(true);
    expect(canAnswer({ ...plan, pro: true }, 'a-challenge-you-solved')).toBe(true);
  });
});

describe('traffic sources', () => {
  it('normalizes referrers and campaign tags', () => {
    expect(normalizeSource({ utmSource: 'Newsletter!', referrer: 'https://www.google.com/' })).toBe('utm:newsletter');
    expect(normalizeSource({ referrer: 'https://www.google.co.uk/search?q=x' })).toBe('google');
    expect(normalizeSource({ referrer: 'https://old.reddit.com/r/jobs' })).toBe('reddit');
    expect(normalizeSource({ referrer: 'https://talklith.com/pricing', self: 'talklith.com' })).toBe('direct');
    expect(normalizeSource({ referrer: 'not a url' })).toBe('direct');
  });
  it('only accepts well-formed sources from the browser', () => {
    expect(cleanSource('utm:newsletter')).toBe('utm:newsletter');
    expect(cleanSource('<script>')).toBe('direct');
    expect(cleanSource(undefined)).toBe('direct');
  });
});

describe('language-model cost estimate', () => {
  it('uses default prices when optional environment values are blank', () => {
    process.env.LLM_PRICE_INPUT_PER_M = '';
    process.env.LLM_PRICE_OUTPUT_PER_M = '   ';
    expect(estimateCostMicros(4000, 1500)).toBe(4950);
  });

  it('uses Gemini 3.5 Flash-Lite prices by default and env overrides', () => {
    delete process.env.LLM_PRICE_INPUT_PER_M;
    delete process.env.LLM_PRICE_OUTPUT_PER_M;
    // 4,000 input + 1,500 output tokens: 4000*0.30 + 1500*2.50 = 4,950 micro-dollars (about half a cent)
    expect(estimateCostMicros(4000, 1500)).toBe(4950);
    process.env.LLM_PRICE_INPUT_PER_M = '1';
    process.env.LLM_PRICE_OUTPUT_PER_M = '10';
    expect(estimateCostMicros(1000, 100)).toBe(2000);
  });
});
