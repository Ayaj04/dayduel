import type { Breakdown } from '../types/db';

export function partnerGoalMetrics(goal: Breakdown, isClosed: boolean) {
  const value = Math.max(0, Number(goal.value) || 0);
  const target = Math.max(0, Number(goal.target) || 0);
  const remaining = Math.max(0, target - value);
  if (goal.direction === 'at_most') {
    const recorded = goal.recorded;
    const status =
      value > target
        ? 'Limit exceeded'
        : isClosed
          ? goal.met
            ? recorded === true && value === 0
              ? 'Within limit · zero confirmed'
              : 'Within limit'
            : recorded === false
              ? 'Not recorded'
              : 'Not completed'
          : recorded === false
            ? 'Not recorded'
            : value > 0
              ? 'Within limit so far'
              : recorded === true
                ? 'Zero activity confirmed'
                : 'No usage logged';
    return {
      value,
      target,
      remaining,
      percent: null,
      barPercent:
        target > 0 ? Math.min(100, Math.round((value / target) * 100)) : value > 0 ? 100 : 0,
      status,
      remainingLabel: `${remaining} ${goal.unit} allowance left`,
    };
  }
  const percent = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return {
    value,
    target,
    remaining,
    percent,
    barPercent: percent,
    status: goal.met
      ? 'Completed'
      : isClosed
        ? 'Incomplete'
        : value > 0
          ? 'In progress'
          : 'Not started',
    remainingLabel: goal.met ? 'Target reached' : `${remaining} ${goal.unit} to go`,
  };
}

export function partnerLoggedTime(timestamp: string, timezone: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(timestamp));
  } catch {
    return timestamp;
  }
}
