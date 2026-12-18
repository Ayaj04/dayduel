import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { datesToClose, today } from '../lib/dates';
import { closeDay, recomputeDay } from '../api/summaries';
import { getProfile } from '../api/profiles';
import { keys, queryClient } from '../lib/query';
import { toast } from '../components/Toast';
import { reconcileDayDuel2 } from '../api/dayduel2';
const running = new Map<string, Promise<void>>();
const lastSync = new Map<string, { date: string; at: number }>();
export function clearDaySync(userId: string) {
  lastSync.delete(userId);
}
export async function syncDays(userId: string, force = false) {
  if (running.has(userId)) return running.get(userId);
  const currentDate = today();
  const previous = lastSync.get(userId);
  if (!force && previous?.date === currentDate && Date.now() - previous.at < 5 * 60_000) return;
  const task = (async () => {
    const profile = await getProfile(userId);
    if (!profile) return;
    for (const date of datesToClose(profile.last_closed_date, currentDate)) await closeDay(date);
    await recomputeDay(currentDate);
    await reconcileDayDuel2();
    lastSync.set(userId, { date: currentDate, at: Date.now() });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.summaries(userId) }),
      queryClient.invalidateQueries({ queryKey: keys.historyView(userId) }),
      queryClient.invalidateQueries({ queryKey: keys.rewards(userId) }),
      queryClient.invalidateQueries({ queryKey: keys.windows(userId) }),
      queryClient.invalidateQueries({ queryKey: keys.tokens(userId) }),
      queryClient.invalidateQueries({ queryKey: keys.proposals(userId) }),
    ]);
  })();
  running.set(userId, task);
  try {
    await task;
  } finally {
    running.delete(userId);
  }
}
export function useDayCloser(userId: string) {
  const [currentDate, setCurrentDate] = useState(today);
  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      setCurrentDate(today());
      void syncDays(userId).catch(() =>
        toast('Could not sync your day. Pull to refresh to retry.', 'error'),
      );
    };
    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    // Also close yesterday if the app stays open across midnight.
    let previous = today();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active' && today() !== previous) {
        previous = today();
        sync();
      }
    }, 30_000);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [userId]);
  return currentDate;
}
