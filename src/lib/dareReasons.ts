import type { Summary } from '../types/db';

export type DareReasonSummary = Pick<
  Summary,
  'summary_date' | 'day_status' | 'is_closed' | 'goals_total' | 'goals_met' | 'breakdown'
>;

export type DareReason = { headline: string; details: string[] };

function quantity(value: number): string {
  return Number.isFinite(value) ? String(value) : '?';
}

function goalReason(goal: DareReasonSummary['breakdown'][number]): string {
  const name = goal.name || 'Unnamed goal';
  if (goal.direction === 'at_most') {
    if (goal.value > goal.target)
      return goal.unit === 'minutes'
        ? `${name}: ${quantity(goal.value)} minutes logged (${quantity(goal.target)}-minute limit)`
        : `${name}: ${quantity(goal.value)} logged (limit ${quantity(goal.target)})`;
    return `${name}: no check-in to confirm the limit`;
  }
  if (goal.unit === 'boolean') return `${name}: not completed`;
  return `${name}: ${quantity(goal.value)} of ${quantity(goal.target)}${goal.unit === 'minutes' ? ' minutes' : ''}`;
}

export function explainDareReason(summary: DareReasonSummary | null | undefined): DareReason {
  if (!summary || !summary.is_closed || !['partial', 'missed'].includes(summary.day_status))
    return {
      headline: 'The goal details for this dare are unavailable.',
      details: [],
    };

  const incomplete = Math.max(0, summary.goals_total - summary.goals_met);
  if (incomplete === 0)
    return { headline: 'The goal details for this dare are unavailable.', details: [] };
  return {
    headline: `${incomplete} of ${summary.goals_total} daily goal${summary.goals_total === 1 ? '' : 's'} not met`,
    details: summary.breakdown.filter((goal) => !goal.met).map(goalReason),
  };
}
