import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { queryClient } from '../lib/query';
export function useRealtimeSync(userId: string) {
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`dayduel:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_summaries' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['summaries'] });
        void queryClient.invalidateQueries({ queryKey: ['partner'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_penalties' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['penalties'] });
        void queryClient.invalidateQueries({ queryKey: ['partner'] });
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
        void queryClient.invalidateQueries({ queryKey: ['profile'] });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);
}
