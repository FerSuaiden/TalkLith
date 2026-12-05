/**
 * Free accounts receive the full report on their complimentary analyses: the feedback itself is the best
 * demonstration of the product. Pro adds analyses, Pro exercises and progress over time.
 * Kept as a single place to gate report fields by plan if that changes.
 */
export function reportForPlan<T>(report: T, pro: boolean): T {
  void pro;
  return report;
}
