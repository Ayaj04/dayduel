import { create } from 'zustand';
import { queryClient } from '../lib/query';
// The PIN only stops someone using my unlocked phone; the real privacy guarantee is RLS.
type LockState = {
  configured: boolean | null;
  unlocked: boolean;
  biometric: boolean;
  setConfigured: (value: boolean, biometric?: boolean) => void;
  unlock: () => void;
  lock: () => void;
  reset: () => void;
};
function clearPartnerCache() {
  void queryClient.cancelQueries({ queryKey: ['partner'] });
  queryClient.removeQueries({ queryKey: ['partner'] });
}
export const useLockStore = create<LockState>((set) => ({
  configured: null,
  unlocked: false,
  biometric: false,
  setConfigured: (configured, biometric = false) => {
    set({ configured, biometric, unlocked: false });
    clearPartnerCache();
  },
  unlock: () => set({ unlocked: true }),
  lock: () => {
    set({ unlocked: false });
    clearPartnerCache();
  },
  reset: () => {
    set({ configured: null, unlocked: false, biometric: false });
    clearPartnerCache();
  },
}));
