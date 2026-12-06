import { db } from './db';
import { alert } from './alert';

/**
 * Daily spend cap for the language model. Each call records its token usage and an estimated cost; once the day's
 * estimate reaches LLM_DAILY_BUDGET_USD (default $10), calls stop until the next UTC day: content feedback is skipped,
 * the analysis is returned to the user's allowance and an alert is sent. This is a safety net next to the provider's
 * own spend cap (Google AI Studio: Project spend caps), not a replacement for it.
 *
 * Prices default to Gemini 3.5 Flash-Lite ($0.30 input / $2.50 output per 1M tokens, Nov 2026) and can be set with
 * LLM_PRICE_INPUT_PER_M and LLM_PRICE_OUTPUT_PER_M (USD per million tokens) for other models.
 */
export const dailyBudgetUsd = () => {
  const v = Number(process.env.LLM_DAILY_BUDGET_USD);
  return Number.isFinite(v) && v > 0 ? v : 10;
};
const price = (name: string, fallback: number) => {
  // An empty value (as in .env.example) means "use the default", not a price of zero, which would disable the cap.
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};
/** Estimated cost in millionths of a dollar (thinking tokens are billed as output). */
export function estimateCostMicros(inputTokens: number, outputTokens: number) {
  return Math.ceil(inputTokens * price('LLM_PRICE_INPUT_PER_M', 0.3) + outputTokens * price('LLM_PRICE_OUTPUT_PER_M', 2.5));
}
export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

export class BudgetError extends Error {
  constructor() {
    super('The daily language-model budget has been reached.');
    this.name = 'BudgetError';
  }
}

export async function assertBudget() {
  const row = await db.llmUsage.findUnique({ where: { day: utcDay() } });
  if (row && row.costMicros >= dailyBudgetUsd() * 1e6) {
    await alert('llm_budget', `Daily language-model budget of $${dailyBudgetUsd()} reached; content feedback is paused until 00:00 UTC.`);
    throw new BudgetError();
  }
}

/** `costMicros` overrides the text-model estimate (speech generation is priced per audio token). */
export async function recordUsage(inputTokens: number, outputTokens: number, costMicros?: number) {
  try {
    const cost = costMicros ?? estimateCostMicros(inputTokens, outputTokens);
    const row = await db.llmUsage.upsert({
      where: { day: utcDay() },
      create: { day: utcDay(), calls: 1, inputTokens, outputTokens, costMicros: cost },
      update: { calls: { increment: 1 }, inputTokens: { increment: inputTokens }, outputTokens: { increment: outputTokens }, costMicros: { increment: cost } },
    });
    const budget = dailyBudgetUsd() * 1e6;
    if (row.costMicros >= 0.8 * budget && row.costMicros - cost < 0.8 * budget)
      await alert('llm_budget_80', `Language-model spend today is about $${(row.costMicros / 1e6).toFixed(2)} of the $${dailyBudgetUsd()} daily budget.`);
  } catch {
    /* usage accounting must not fail an analysis */
  }
}
