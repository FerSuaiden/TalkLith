import { describe, it, expect } from 'vitest';
import { lexicalMetrics, parseAcoustics } from '@/analysis/metrics';
import { summarizePose, type PoseFrame } from '@/analysis/visual';
import { verifyEvidence } from '@/analysis/content';
import { isPro } from '@/lib/entitlement';
import { comparison, practiceStats } from '@/lib/progress';
import { credentialsSchema } from '@/lib/schemas';
import { reportForPlan } from '@/lib/report-access';
import type { ContentAssessment, Report } from '@/lib/schemas';
describe('objective audio measurements', () => {
  it('computes rate from actual recording duration and never treats like or so as fillers', () => {
    const result = lexicalMetrics('Um, I like this. So I I tried again. Uh.', 30);
    expect(result.wordCount).toBe(10);
    expect(result.wordsPerMinute).toBe(20);
    expect(result.fillerCount).toBe(2);
    expect(result.repetitions).toEqual([{ phrase: 'i', count: 1 }]);
  });
  it('handles no words and invalid duration without invented activity', () => {
    expect(lexicalMetrics('', 0)).toMatchObject({
      wordCount: 0,
      wordsPerMinute: 0,
      fillerCount: 0,
    });
  });
  it('clamps trailing low-energy intervals to media duration', () => {
    const result = parseAcoustics(
      'silence_start: 1\nsilence_end: 3.2\nsilence_start: 8\nmean_volume: -21.5 dB\nmax_volume: -2.1 dB',
      10,
    );
    expect(result.lowEnergySeconds).toBe(4.2);
    expect(result.longLowEnergyCount).toBe(2);
    expect(result.meanVolumeDb).toBe(-21.5);
  });
  it('does not replace missing amplitude data with zeros', () => {
    expect(parseAcoustics('', 20)).toMatchObject({
      meanVolumeDb: null,
      peakVolumeDb: null,
      lowEnergyIntervals: [],
    });
  });
});
describe('evidence and access', () => {
  const transcript = 'I led the project and wrote the final proposal.';
  const content: ContentAssessment = {
    summary: 'Example',
    rubric: [
      { dimension: 'Structure', score: 3, reason: 'Example', evidence: transcript },
      { dimension: 'Structure', score: 5, reason: 'Duplicate', evidence: transcript },
    ],
    strengths: [{ title: 'Unsupported', detail: 'Ignored', evidence: 'Words the user never said' }],
    recommendations: [
      {
        title: 'Be specific',
        observation: 'Action',
        why: 'Context',
        practice: 'Try again',
        evidence: 'I led the project',
        alternative: null,
      },
      {
        title: 'Unsupported',
        observation: 'Ignored',
        why: 'Ignored',
        practice: 'Ignored',
        evidence: 'Invented transcript',
        alternative: null,
      },
    ],
  };
  it('rejects invented evidence and duplicate rubric dimensions', () => {
    const checked = verifyEvidence(content, transcript);
    expect(checked.strengths).toEqual([]);
    expect(checked.recommendations).toHaveLength(1);
    expect(checked.rubric).toHaveLength(1);
  });
  it('enforces paid period dates rather than trusting active status', () => {
    const now = new Date('2026-11-08');
    expect(
      isPro(
        {
          subscriptionStatus: 'active',
          periodStart: new Date('2026-11-01'),
          periodEnd: new Date('2026-12-01'),
        },
        now,
      ),
    ).toBe(true);
    expect(
      isPro(
        {
          subscriptionStatus: 'active',
          periodStart: new Date('2026-10-01'),
          periodEnd: new Date('2026-11-01'),
        },
        now,
      ),
    ).toBe(false);
    expect(
      isPro(
        {
          subscriptionStatus: 'past_due',
          periodStart: new Date('2026-11-01'),
          periodEnd: new Date('2026-12-01'),
        },
        now,
      ),
    ).toBe(false);
  });
  it('normalizes account email and prevents bcrypt Unicode truncation', () => {
    expect(
      credentialsSchema.parse({ email: ' USER@EXAMPLE.COM ', password: 'long-password' }).email,
    ).toBe('user@example.com');
    expect(
      credentialsSchema.safeParse({ email: 'a@b.com', password: '🔒'.repeat(20) }).success,
    ).toBe(false);
  });
  it('restricts basic feedback at the server boundary', () => {
    const report = {
      content: {
        ...content,
        recommendations: Array(3).fill(content.recommendations[0]),
        strengths: Array(3).fill({ title: 'x', detail: 'x', evidence: transcript }),
      },
    } as Report;
    expect(reportForPlan(report, false).content?.recommendations).toHaveLength(1);
    expect(reportForPlan(report, true).content?.recommendations).toHaveLength(3);
  });
  it('does not compare incompatible analysis versions', () => {
    const current = { version: '1.0' } as Report;
    expect(comparison(current, { version: '2.0' } as Report)).toBeNull();
  });
  it('keeps streak and weekly practice separate from performance', () => {
    const sessions = ['2026-11-06', '2026-11-07', '2026-11-08'].map((date) => ({
      createdAt: new Date(date + 'T12:00:00Z'),
      duration: 60,
      report: null,
      exerciseId: 'tell-your-story',
    }));
    expect(practiceStats(sessions, new Date('2026-11-08T18:00:00Z'))).toMatchObject({
      streak: 3,
      weekly: 3,
      minutes: 3,
      completed: 3,
    });
  });
});
describe('visual uncertainty', () => {
  const point = (x: number, y: number) => ({ x, y, visibility: 0.95 });
  const frame: PoseFrame = {
    nose: point(0.5, 0.2),
    leftShoulder: point(0.3, 0.4),
    rightShoulder: point(0.7, 0.4),
    leftWrist: point(0.2, 0.7),
    rightWrist: point(0.8, 0.7),
  };
  it('omits measurements when framing or visibility is poor', () => {
    const result = summarizePose([frame, ...Array(20).fill(null)]);
    expect(result.shoulderTiltDegrees).toBeNull();
    expect(result.reason).toBeTruthy();
  });
  it('reports only camera-relative movement for adequate samples', () => {
    const result = summarizePose(Array(15).fill(frame));
    expect(result.coverage).toBe(1);
    expect(result.shoulderTiltDegrees).toBe(0);
    expect(result.noseDisplacement).toBe(0);
    expect(result.wristTravel).toBe(0);
    expect(result).not.toHaveProperty('confidence');
  });
  it('does not accept landmarks outside the camera frame', () => {
    const result = summarizePose(Array(15).fill({ ...frame, nose: point(1.5, 0.2) }));
    expect(result.validSamples).toBe(0);
  });
});
