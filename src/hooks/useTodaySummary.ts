import { useSummaries } from './useData';
import { today } from '../lib/dates';
export function useTodaySummary(active = true) {
  const query = useSummaries(active);
  return { ...query, summary: query.data?.find((s) => s.summary_date === today()) };
}
