import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { queryClient } from '../lib/query';
import { useProfile } from './useProfile';
export function useRealtimeSync(userId: string) {
  const partnerEnabled = useProfile().data?.partner_space_enabled ?? false;
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`dayduel:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_summaries' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['summaries'] });
        if (partnerEnabled) void queryClient.invalidateQueries({ queryKey: ['partner'] });
      })
      // DELETE payloads can contain only a primary key. Refetch by query key;
      // never infer ownership or partner identity from the old row.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_penalties' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['penalties'] });
        if (partnerEnabled) void queryClient.invalidateQueries({ queryKey: ['partner'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partnerships' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['partnership'] });
        queryClient.removeQueries({ queryKey: ['partner'] });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
        void queryClient.invalidateQueries({ queryKey: ['cards'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void queryClient.cancelQueries({ queryKey: ['partner'] });
        queryClient.removeQueries({ queryKey: ['partner'] });
        void queryClient.cancelQueries({ queryKey: ['partner-profile'] });
        queryClient.removeQueries({ queryKey: ['partner-profile'] });
        void queryClient.invalidateQueries({ queryKey: ['profile'] });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
      })
      .subscribe();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && partnerEnabled) {
        void queryClient.invalidateQueries({ queryKey: ['partnership'] });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
        void queryClient.invalidateQueries({ queryKey: ['partner'] });
      }
    });
    return () => {
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId, partnerEnabled]);
}
