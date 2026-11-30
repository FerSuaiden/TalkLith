import { beforeEach, describe, expect, it, vi } from 'vitest';
const llm = vi.hoisted(() => ({ generateStructured: vi.fn() }));
vi.mock('@/lib/llm', () => llm);
import { followUpQuestion, namesFromText, questionsFromPosting, quotedIn } from '@/analysis/questions';
import { getExercise } from '@/lib/exercises';
import { shortTitle, sessionLabel } from '@/lib/custom-questions';

const posting = `Customer Success Manager — Brightwave
Own onboarding for new accounts and drive adoption in the first 90 days.
Identify accounts at risk of churn and lead the save plan with Support and Product.
Experience with Salesforce or HubSpot.`;

beforeEach(() => llm.generateStructured.mockReset());

describe('questions from a job posting', () => {
  it('keeps only questions grounded in a quoted line of the posting, without invented names', async () => {
    llm.generateStructured.mockResolvedValueOnce({
      role: 'Customer Success Manager',
      company: 'Brightwave',
      questions: [
        { question: 'Tell me about a time you identified an account at risk of churn and led a save plan.', kind: 'behavioral', basis: 'Identify accounts at risk of churn and lead the save plan' },
        { question: 'Tell me about a time you managed a renewal negotiation.', kind: 'behavioral', basis: 'Negotiate renewals with procurement' },
        { question: 'How would you use Gainsight to track adoption?', kind: 'role', basis: 'drive adoption in the first 90 days' },
        { question: 'Why are you interested in this role at Brightwave?', kind: 'motivation', basis: 'Customer Success Manager — Brightwave' },
        { question: 'Why are you interested in this role at Brightwave?', kind: 'motivation', basis: 'Customer Success Manager — Brightwave' },
      ],
    });
    const r = await questionsFromPosting(posting);
    expect(r.company).toBe('Brightwave');
    expect(r.questions.map((q) => q.question)).toEqual([
      'Tell me about a time you identified an account at risk of churn and led a save plan.',
      'Why are you interested in this role at Brightwave?',
    ]);
  });
  it('matches quotes regardless of case, spacing and quote marks', () => {
    expect(quotedIn('drive  ADOPTION in the first 90 days', posting)).toBe(true);
    expect(quotedIn('ok', posting)).toBe(false);
    expect(namesFromText('How have you used Salesforce or HubSpot?', posting)).toBe(true);
    expect(namesFromText('How have you used Zendesk?', posting)).toBe(false);
    expect(namesFromText("Tell me about a time I'd say you led onboarding.", posting)).toBe(true);
  });
});

describe('follow-up question', () => {
  const transcript = 'We launched four days late instead of two weeks. The campaign still ran and I owned the communication with marketing.';
  it('returns a follow-up grounded in the answer and retries once when the quote is not in it', async () => {
    llm.generateStructured
      .mockResolvedValueOnce({ question: 'Why did you miss the deadline?', basis: 'we missed the deadline badly', why: 'They want to know.' })
      .mockResolvedValueOnce({ question: 'How did you tell marketing about the delay?', basis: 'I owned the communication with marketing', why: 'They want to see how you handle bad news.' });
    const f = await followUpQuestion(transcript, getExercise('a-challenge-you-solved')!);
    expect(f).toEqual({ question: 'How did you tell marketing about the delay?', basis: 'I owned the communication with marketing', why: 'They want to see how you handle bad news.' });
    expect(llm.generateStructured).toHaveBeenCalledTimes(2);
  });
  it('gives up instead of showing an ungrounded question', async () => {
    llm.generateStructured.mockResolvedValue({ question: 'What was your budget?', basis: 'the budget was huge', why: '' });
    expect(await followUpQuestion(transcript, getExercise('a-challenge-you-solved')!)).toBeNull();
  });
});

describe('labels for own questions', () => {
  it('shortens long questions at a word boundary and labels sessions by their real question or topic', () => {
    expect(shortTitle('Tell me about a time you had to convince a skeptical executive to change a decision they had already made.')).toBe(
      'Tell me about a time you had to convince a skeptical…',
    );
    expect(sessionLabel({ exerciseId: 'your-question', customQuestion: { prompt: 'Why should we hire you?' } })).toEqual({ title: 'Why should we hire you?', category: 'Your question' });
    expect(sessionLabel({ exerciseId: 'read-and-explain', briefing: { id: 'network-effect' } }).category).toBe('Read & explain');
    expect(sessionLabel({ exerciseId: 'tell-your-story' })).toEqual({ title: 'Tell your story', category: 'Job Interviews' });
  });
});
