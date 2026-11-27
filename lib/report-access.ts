import type { Report } from './schemas';
export function reportForPlan(report: Report, pro: boolean): Report {
  if (pro || !report.content) return report;
  return {
    ...report,
    content: {
      ...report.content,
      rubric: report.content.rubric.filter((r) => ['Relevance', 'Structure'].includes(r.dimension)),
      strengths: report.content.strengths.slice(0, 1),
      recommendations: report.content.recommendations.slice(0, 1),
    },
  };
}
