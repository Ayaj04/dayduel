import type { Activity, Breakdown, Log, Summary } from '../types/db.ts';
import { shiftDate, weekStart } from './dates.ts';

export function scoreDay(
  activities: Activity[],
  logs: Log[],
): { points: number; goalsMet: number; breakdown: Breakdown[] } {
  const totals = new Map<string, number>();
  for (const log of logs)
    totals.set(log.activity_id, (totals.get(log.activity_id) ?? 0) + Number(log.value));
  const breakdown = activities
    .filter((a) => a.is_active)
    .map((a) => {
      const value = totals.get(a.id) ?? 0;
      const met =
        logs.length > 0 &&
        (a.direction === 'at_least' ? value >= a.daily_target : value <= a.daily_target);
      const points =
        logs.length === 0
          ? 0
          : a.direction === 'at_most'
            ? met
              ? a.points_weight
              : 0
            : a.daily_target === 0
              ? a.points_weight
              : Math.round(a.points_weight * Math.min(value / a.daily_target, 1));
      return {
        activity_id: a.id,
        name: a.name,
        category: a.category,
        unit: a.unit,
        direction: a.direction,
        target: a.daily_target,
        value,
        met,
        points,
      };
    });
  const goalsMet = breakdown.filter((b) => b.met).length;
  return {
    breakdown,
    goalsMet,
    points: Math.min(
      100,
      breakdown.reduce((sum, b) => sum + b.points, 0) +
        (goalsMet > 0 && goalsMet === breakdown.length ? 20 : 0),
    ),
  };
}
export function streak(summaries: Summary[], currentDate: string): number {
  const byDate = new Map(summaries.map((s) => [s.summary_date, s]));
  const current = byDate.get(currentDate);
  let count =
    current && current.goals_total > 0 && current.goals_met === current.goals_total ? 1 : 0;
  for (let date = shiftDate(currentDate, -1); byDate.has(date); date = shiftDate(date, -1)) {
    const status = byDate.get(date)?.day_status;
    if (status === 'holiday') continue;
    if (status !== 'won') break;
    count++;
  }
  return count;
}
export function bestStreak(summaries: Summary[]): number {
  let best = 0,
    current = 0,
    previous = '';
  for (const summary of [...summaries].sort((a, b) =>
    a.summary_date.localeCompare(b.summary_date),
  )) {
    if (summary.day_status === 'holiday') {
      previous = summary.summary_date;
      continue;
    }
    if (
      summary.day_status !== 'won' &&
      !(
        summary.day_status === 'open' &&
        summary.goals_total > 0 &&
        summary.goals_met === summary.goals_total
      )
    ) {
      current = 0;
      previous = summary.summary_date;
      continue;
    }
    current = previous && shiftDate(previous, 1) === summary.summary_date ? current + 1 : 1;
    best = Math.max(best, current);
    previous = summary.summary_date;
  }
  return best;
}
export const weeklyPoints = (summaries: Summary[], start: string) =>
  summaries
    .filter((s) => s.is_closed && weekStart(s.summary_date) === start)
    .reduce((sum, s) => sum + s.points, 0);
export function goalPercent(summaries: Summary[]): number {
  const total = summaries.reduce((sum, s) => sum + s.goals_total, 0);
  return total ? Math.round((100 * summaries.reduce((sum, s) => sum + s.goals_met, 0)) / total) : 0;
}
