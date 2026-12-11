import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { datesToClose, today } from '../lib/dates';
import { closeDay, recomputeDay } from '../api/summaries';
import { getProfile } from '../api/profiles';
import { invalidateOwn } from '../lib/query';
import { toast } from '../components/Toast';
import { useLockStore } from '../store/lockStore';
const running = new Map<string, Promise<void>>();
export async function syncDays(userId: string) {
  if (running.has(userId)) return running.get(userId);
  const task = (async () => {
    const profile = await getProfile(userId);
    if (!profile) return;
    const currentDate = today();
    for (const date of datesToClose(profile.last_closed_date, currentDate)) await closeDay(date);
    await recomputeDay(currentDate);
    await invalidateOwn(userId);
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
      else useLockStore.getState().lock();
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
