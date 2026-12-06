import type { Session } from '@prisma/client';
import { db } from './db';

/**
 * The previous attempt at the same question (same exercise, own question or Read & explain topic, same analysis
 * version), used for "compared with last time" on the report page and in the PDF.
 */
export function previousAttempt(
  s: Pick<Session, 'userId' | 'exerciseId' | 'customQuestionId' | 'briefing' | 'analysisVersion' | 'createdAt'>,
) {
  return db.session.findFirst({
    where: {
      userId: s.userId,
      exerciseId: s.exerciseId,
      customQuestionId: s.customQuestionId,
      ...(s.briefing ? { briefing: { path: ['id'], equals: (s.briefing as { id: string }).id } } : {}),
      status: { in: ['completed', 'partial'] },
      analysisVersion: s.analysisVersion,
      createdAt: { lt: s.createdAt },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, report: true, createdAt: true },
  });
}
