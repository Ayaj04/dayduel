import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
type TimerState = {
  activityId: string | null;
  startedAt: number | null;
  stoppedAt: number | null;
  userId: string | null;
  start: (activityId: string, userId: string) => void;
  stop: () => void;
  clear: () => void;
};
export const useTimerStore = create<TimerState>()(
  persist(
    (set, get) => ({
      activityId: null,
      startedAt: null,
      stoppedAt: null,
      userId: null,
      start: (activityId, userId) => {
        if (!get().activityId) set({ activityId, userId, startedAt: Date.now(), stoppedAt: null });
      },
      stop: () => set({ stoppedAt: Date.now() }),
      clear: () => set({ activityId: null, startedAt: null, stoppedAt: null, userId: null }),
    }),
    {
      name: 'dayduel-timer',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        activityId: state.activityId,
        startedAt: state.startedAt,
        stoppedAt: state.stoppedAt,
        userId: state.userId,
      }),
    },
  ),
);
