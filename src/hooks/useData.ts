import { useMutation, useQuery } from '@tanstack/react-query';
import { getActivities } from '../api/activities';
import { addLog, deleteLog, getLogs } from '../api/logs';
import { getSummaries, recomputeTodayDebounced } from '../api/summaries';
import { getCards, getPenalties } from '../api/penalties';
import { getHolidays } from '../api/holidays';
import { keys, invalidateOwn } from '../lib/query';
import { today } from '../lib/dates';
import { useUserId } from './useSession';
import { useProfile } from './useProfile';
import { toast } from '../components/Toast';
export function useActivities() {
  const id = useUserId();
  return useQuery({
    queryKey: keys.activities(id),
    queryFn: () => getActivities(id),
    enabled: !!id,
  });
}
export function useLogs() {
  const id = useUserId(),
    date = today();
  return useQuery({
    queryKey: keys.logs(id, date),
    queryFn: () => getLogs(id, date),
    enabled: !!id,
  });
}
export function useSummaries() {
  const id = useUserId();
  return useQuery({ queryKey: keys.summaries(id), queryFn: () => getSummaries(id), enabled: !!id });
}
export function usePenalties() {
  const id = useUserId();
  return useQuery({ queryKey: keys.penalties(id), queryFn: () => getPenalties(id), enabled: !!id });
}
export function useCards() {
  const id = useUserId();
  const profile = useProfile().data;
  const includePartner = profile?.partner_space_enabled ?? false;
  return useQuery({
    queryKey: [...keys.cards(id), includePartner],
    queryFn: () => getCards(id, includePartner),
    enabled: !!id && !!profile,
  });
}
export function useHolidays() {
  const id = useUserId();
  return useQuery({ queryKey: keys.holidays(id), queryFn: () => getHolidays(id), enabled: !!id });
}
export async function refreshScores(id: string) {
  // A successful write must not be presented as failed if only recomputation fails:
  // retrying the original log could otherwise double-count it.
  try {
    await recomputeTodayDebounced();
  } catch {
    toast('Entry saved. Pull to refresh to sync your score.', 'error');
  }
  await invalidateOwn(id);
}
export function useAddLog() {
  const id = useUserId();
  return useMutation({
    mutationFn: async (input: {
      activityId: string;
      value: number;
      source?: 'manual' | 'timer';
      note?: string;
      partnerDescription?: string;
    }) => {
      await addLog(
        id,
        input.activityId,
        input.value,
        input.source,
        input.note,
        input.partnerDescription,
      );
      await refreshScores(id);
    },
  });
}
export function useDeleteLog() {
  const id = useUserId();
  return useMutation({
    mutationFn: async (logId: string) => {
      await deleteLog(logId, id);
      await refreshScores(id);
    },
  });
}
