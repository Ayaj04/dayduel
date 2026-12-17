import type { Penalty } from '../types/db';

export type PartnerDareFilter = 'pending' | 'done' | 'expired' | 'all';

export function partnerLocalDate(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function partnerDareStatus(
  dare: Pick<Penalty, 'status' | 'due_date'>,
  localDate: string,
): Exclude<PartnerDareFilter, 'all'> {
  if (dare.status === 'done') return 'done';
  return dare.due_date < localDate ? 'expired' : 'pending';
}

export function partnerDareCounts(dares: Penalty[], localDate: string) {
  const counts = { all: dares.length, pending: 0, done: 0, expired: 0 };
  for (const dare of dares) counts[partnerDareStatus(dare, localDate)]++;
  return counts;
}

export function filteredPartnerDares(
  dares: Penalty[],
  filter: PartnerDareFilter,
  localDate: string,
) {
  const order = { pending: 0, expired: 1, done: 2 };
  return dares
    .filter((dare) => filter === 'all' || partnerDareStatus(dare, localDate) === filter)
    .sort((a, b) => {
      const statusA = partnerDareStatus(a, localDate);
      const statusB = partnerDareStatus(b, localDate);
      if (filter === 'all' && statusA !== statusB) return order[statusA] - order[statusB];
      if (statusA === 'pending')
        return a.due_date.localeCompare(b.due_date) || a.created_at.localeCompare(b.created_at);
      return b.created_at.localeCompare(a.created_at);
    });
}

export function calendarDaysRemaining(dueDate: string, localDate: string): number {
  const toUtc = (date: string) => {
    const [year, month, day] = date.split('-').map(Number);
    return Date.UTC(year!, month! - 1, day!);
  };
  return Math.round((toUtc(dueDate) - toUtc(localDate)) / 86_400_000);
}
