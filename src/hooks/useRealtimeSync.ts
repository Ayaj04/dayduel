import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { keys, queryClient } from '../lib/query';
import { useProfile } from './useProfile';

function invalidate(key: readonly unknown[]) {
  void queryClient.invalidateQueries({ queryKey: key });
}
export function useRealtimeSync(userId: string, pathname: string) {
  const partnerEnabled = useProfile().data?.partner_space_enabled ?? false;
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setForeground(active);
      if (active) {
        // Consent and pairing can change while the socket is disconnected.
        void queryClient.invalidateQueries({ queryKey: keys.profile(userId) });
        void queryClient.invalidateQueries({ queryKey: keys.partnership(userId) });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
        void queryClient.invalidateQueries({
          predicate: (query) => query.isActive() && query.isStale(),
          refetchType: 'active',
        });
      }
    });
    return () => listener.remove();
  }, [userId]);

  useEffect(() => {
    if (!userId || !foreground) return;
    const todayScreen = pathname === '/' || pathname.endsWith('/today');
    const duelScreen = partnerEnabled && pathname.endsWith('/duel');
    const dareScreen = pathname.endsWith('/dares');
    const historyScreen = pathname.endsWith('/history');
    const channel = supabase.channel('dayduel:own:' + userId + ':' + pathname);
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: 'id=eq.' + userId },
      () => invalidate(keys.profile(userId)),
    );
    if (todayScreen || duelScreen || historyScreen) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_summaries', filter: 'user_id=eq.' + userId },
        () => {
          invalidate(keys.summaries(userId));
          invalidate(keys.historyView(userId));
        },
      );
    }
    if (todayScreen || dareScreen) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_penalties', filter: 'user_id=eq.' + userId },
        () => {
          invalidate(keys.penalties(userId));
          invalidate(['pending-penalty-count', userId]);
        },
      );
    }
    if (partnerEnabled && (todayScreen || duelScreen || dareScreen)) {
      for (const field of ['requester_id', 'partner_id']) {
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'partnerships', filter: field + '=eq.' + userId },
          () => {
            void queryClient.cancelQueries({ queryKey: keys.partner(userId) });
            queryClient.removeQueries({ queryKey: keys.partner(userId) });
            void queryClient.cancelQueries({ queryKey: keys.partnerDetails(userId) });
            queryClient.removeQueries({ queryKey: keys.partnerDetails(userId) });
            void queryClient.cancelQueries({ queryKey: ['partner-profile'] });
            queryClient.removeQueries({ queryKey: ['partner-profile'] });
            invalidate(keys.partnership(userId));
          },
        );
      }
    }
    if (todayScreen) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'performance_rewards',
          filter: 'user_id=eq.' + userId,
        },
        () => {
          invalidate(keys.rewards(userId));
          invalidate(keys.summaries(userId));
          invalidate(keys.historyView(userId));
        },
      );
    }
    if (dareScreen) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'penalty_windows', filter: 'user_id=eq.' + userId },
        () => invalidate(keys.windows(userId)),
      );
      for (const field of ['recipient_id', 'proposer_id']) {
        channel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'personal_dare_proposals',
            filter: field + '=eq.' + userId,
          },
          () => {
            invalidate(keys.proposals(userId));
            invalidate(keys.tokens(userId));
          },
        );
      }
    }
    if (dareScreen || duelScreen) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'penalty_cards', filter: 'created_by=eq.' + userId },
        () => invalidate(keys.cards(userId)),
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, pathname, foreground, partnerEnabled]);
}
