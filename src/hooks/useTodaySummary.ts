import { useSummaries } from './useData';
import { today } from '../lib/dates';
export function useTodaySummary() {
  const query = useSummaries();
  return { ...query, summary: query.data?.find((s) => s.summary_date === today()) };
}
