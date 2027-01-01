import { useMutation, useQuery } from '@tanstack/react-query';
import { getActivities } from '../api/activities';
import { addLog, deleteLog, getLogs } from '../api/logs';
import { getDareReasonSummaries, getSummaries, recomputeTodayDebounced } from '../api/summaries';
import { getCards, getOwnPenalties, getPendingPenaltyCount } from '../api/penalties';
import { getHolidays } from '../api/holidays';
import { keys, queryClient, freshness } from '../lib/query';
import { today } from '../lib/dates';
import { useUserId } from './useSession';
import { useProfile } from './useProfile';
import { toast } from '../components/Toast';
import { usePersonalSnapshot } from '../lib/personalCache';
export function useActivities(active = true) {
  const id = useUserId();
  const ready = usePersonalSnapshot(id, 'activities', keys.activities(id));
  return useQuery({
    queryKey: keys.activities(id),
    queryFn: ({ signal }) => getActivities(id, signal),
    enabled: !!id && active && ready,
  });
}
export function useLogs(active = true) {
  const id = useUserId(),
    date = today();
  return useQuery({
    queryKey: keys.logs(id, date),
    queryFn: () => getLogs(id, date),
    enabled: !!id && active,
  });
}
export function useSummaries(active = true) {
  const id = useUserId();
  return useQuery({
    queryKey: keys.summaries(id),
    queryFn: ({ signal }) => getSummaries(id, signal),
    enabled: !!id && active,
    staleTime: freshness.week,
  });
}
export function usePenalties(active = true, status: 'pending' | 'done' = 'pending', limit = 25) {
  const id = useUserId();
  return useQuery({
    queryKey: [...keys.penalties(id), status, limit],
    queryFn: ({ signal }) => getOwnPenalties(id, status, limit, signal),
    enabled: !!id && active,
  });
}
export function useDareReasonSummaries(dates: string[], active = true) {
  const id = useUserId();
  return useQuery({
    queryKey: keys.dareReasons(id, dates),
    queryFn: ({ signal }) => getDareReasonSummaries(id, dates, signal),
    enabled: !!id && active && dates.length > 0,
    staleTime: freshness.history,
  });
}
export function usePendingPenaltyCount(active = true) {
  const id = useUserId();
  return useQuery({
    queryKey: ['pending-penalty-count', id],
    queryFn: ({ signal }) => getPendingPenaltyCount(id, signal),
    enabled: !!id && active,
  });
}
export function useCards(active = true) {
  const id = useUserId();
  const profile = useProfile().data;
  const includePartner = profile?.partner_space_enabled ?? false;
  return useQuery({
    queryKey: [...keys.cards(id), includePartner],
    queryFn: ({ signal }) => getCards(id, includePartner, signal),
    enabled: !!id && !!profile && active,
    staleTime: freshness.catalog,
  });
}
export function useHolidays(active = true) {
  const id = useUserId();
  const ready = usePersonalSnapshot(id, 'holidays', keys.holidays(id));
  return useQuery({
    queryKey: keys.holidays(id),
    queryFn: ({ signal }) => getHolidays(id, signal),
    enabled: !!id && active && ready,
  });
}
export async function refreshScores(id: string) {
  // A successful write must not be presented as failed if only recomputation fails:
  // retrying the original log could otherwise double-count it.
  try {
    await recomputeTodayDebounced();
  } catch {
    toast('Entry saved. Pull to refresh to sync your score.', 'error');
  }
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.logs(id, today()) }),
    queryClient.invalidateQueries({ queryKey: keys.summaries(id) }),
    queryClient.invalidateQueries({ queryKey: keys.historyView(id) }),
    queryClient.invalidateQueries({ queryKey: keys.rewards(id) }),
  ]);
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
