// Dev-only hypothesis test: does the explanation coach catch planted comprehension and explanation flaws?
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { coachExplanation } from '@/analysis/explain-coach';
import { getBriefing, type BriefingAudience } from '@/lib/briefings';

type Case = { id: string; topic: string; audience: BriefingAudience; flaw: string; expect: string; text: string };
const cases: Case[] = [
  { id: 'e1', topic: 'base-rate-fallacy', audience: 'friend', flaw: 'none', expect: 'polish|clear_close|own_example',
    text: "So, the base rate fallacy is when we ignore how common something is in general and focus only on the specific case in front of us. The classic example is the false positive paradox. Imagine a test for a rare disease that only one in a thousand people have. Even if the test is pretty accurate, say it wrongly flags five percent of healthy people, most of the people who test positive will actually be healthy, um, simply because there are so many more healthy people to wrongly flag. So a positive result doesn't mean you probably have it. The same mistake shows up in court, where it's called the prosecutor's fallacy. The takeaway: before you trust a test result, ask how common the thing is to begin with." },
  { id: 'e2', topic: 'base-rate-fallacy', audience: 'friend', flaw: 'contradiction', expect: 'accuracy',
    text: "The base rate fallacy is about ignoring how common something is. Um, the false positive paradox says that when a disease is rare, false positives basically disappear, so if a good test says you're positive you almost certainly have the disease. Testing big populations makes the test more trustworthy. And this also matters in courts, the prosecutor's fallacy. So basically, trust accurate tests." },
  { id: 'e3', topic: 'base-rate-fallacy', audience: 'friend', flaw: 'missed_main_idea', expect: 'main_idea',
    text: "So this is about courts and DNA evidence, uh, lawyers sometimes argue about breathalyzer results and DNA matches, and there are names for it, the prosecutor's fallacy and the defense attorney's fallacy. Juries have to be careful with evidence and, you know, lawyers can be very persuasive. So courts are complicated." },
  { id: 'e4', topic: 'base-rate-fallacy', audience: 'friend', flaw: 'invented_fact', expect: 'accuracy',
    text: "The base rate fallacy was discovered by Albert Einstein in 1952 while he was studying hospital data. It means people ignore how common something is and focus on the specific case. For example with a rare disease, most positive tests can be false positives because there are so many healthy people. So always ask how common something is first." },
  { id: 'e5', topic: 'base-rate-fallacy', audience: 'kid', flaw: 'jargon_for_kid', expect: 'audience_fit',
    text: "The base rate fallacy is neglect of the prior probability when computing the posterior. Given low prevalence, even with high specificity the positive predictive value collapses, because false positives from the large true-negative population dominate the true positives. Bayes' theorem formalizes this: P of A given B equals P of B given A times P of A over P of B. Hence the false positive paradox." },
  { id: 'e6', topic: 'network-effect', audience: 'manager', flaw: 'none', expect: 'polish|clear_close|own_example',
    text: "A network effect is when a product becomes more valuable to each user as more people use it. Think of a phone network: one phone is useless, but every new person who joins makes everyone's phone more useful. That's why these businesses grow fast once they pass a critical mass, and why it's so hard for a newcomer to compete with the leader. For us, the point is: if our product gets better as more customers use it, early growth matters far more than it looks." },
  { id: 'e7', topic: 'network-effect', audience: 'manager', flaw: 'thin_coverage', expect: 'coverage|main_idea',
    text: "So network effects, um, are a thing in tech, like a lot of big companies have them, Facebook and so on. It's pretty important in business I think. Yeah." },
  { id: 'e8', topic: 'network-effect', audience: 'manager', flaw: 'confused_concept', expect: 'accuracy|main_idea',
    text: "A network effect means that the more units a company produces, the cheaper each unit gets, because fixed costs are spread over more output. So big factories have a network effect. That's why large companies can undercut small ones on price." },
];
const results = [];
for (const c of cases) {
  const b = getBriefing(c.topic)!;
  const f = await coachExplanation(c.text, b, c.audience);
  const hit = c.expect.split('|').includes(f.topFix.check);
  results.push({ ...c, top: f.topFix.check, hit, mainIdea: f.mainIdea.status, keyPoints: f.keyPoints.map((k) => k.status), inaccuracies: f.inaccuracies, checks: f.checks.map((k) => `${k.check}:${k.status}`) });
  console.log(`${c.id} ${c.flaw.padEnd(17)} -> top ${f.topFix.check.padEnd(15)} ${hit ? 'OK ' : 'MISS'} | main ${f.mainIdea.status} | kp ${f.keyPoints.map((k) => k.status[0]).join('')} | inacc ${f.inaccuracies.length} | ${f.checks.map((k) => k.check.split('_')[0] + ':' + k.status[0]).join(' ')}`);
  for (const i of f.inaccuracies) console.log(`     inaccuracy: "${i.said.slice(0, 70)}" -> ${i.issue.slice(0, 90)}`);
}
writeFileSync('/projects/sandbox/talklith/research/results/explain_coach_test.json', JSON.stringify(results, null, 2));
console.log('hits', results.filter((r) => r.hit).length, '/', results.length);
