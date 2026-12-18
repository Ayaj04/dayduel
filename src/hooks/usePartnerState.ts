import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getPartnership } from '../api/partnership';
import { getProfile } from '../api/profiles';
import { getPartnerSummaries, getPartnerSummaryToday } from '../api/summaries';
import { getPenalties } from '../api/penalties';
import { getWindows } from '../api/dayduel2';
import { keys, queryClient } from '../lib/query';
import { canViewPartnerStats } from '../lib/partnerVisibility';
import { supabase } from '../lib/supabase';
import { today } from '../lib/dates';
import { useUserId } from './useSession';
import { useProfile } from './useProfile';
export function usePartnerState({
  active = true,
  includeSummaries = true,
  summaryRange = 'recent',
  includePenalties = true,
  includeWindows = true,
}: {
  active?: boolean;
  includeSummaries?: boolean;
  summaryRange?: 'recent' | 'today';
  includePenalties?: boolean;
  includeWindows?: boolean;
} = {}) {
  const id = useUserId(),
    enabled = useProfile().data?.partner_space_enabled ?? false;
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) =>
      setForeground(state === 'active'),
    );
    return () => listener.remove();
  }, []);
  const pairing = useQuery({
    queryKey: keys.partnership(id),
    queryFn: ({ signal }) => getPartnership(id, signal),
    enabled: !!id && enabled && active,
  });
  const pair = pairing.data;
  const partnerId =
    pair?.status === 'active'
      ? pair.requester_id === id
        ? pair.partner_id
        : pair.requester_id
      : null;
  const profile = useQuery({
    queryKey: ['partner-profile', partnerId],
    queryFn: ({ signal }) => getProfile(partnerId!, signal),
    enabled: enabled && active && !!partnerId,
    staleTime: 0,
    gcTime: 0,
    // RLS may suppress a Realtime event when the owner turns Partner Space off.
    // A foreground refresh bounds how long an already open screen can show stale consent.
    refetchInterval: active && foreground ? 10_000 : false,
  });
  const visible = canViewPartnerStats(
    enabled,
    !!partnerId,
    !!profile.data?.share_with_partner && !!profile.data?.partner_space_enabled,
  );
  useEffect(() => {
    if (!active || !foreground || !visible || !partnerId) return;
    const channel = supabase.channel('dayduel:partner:' + id + ':' + partnerId);
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles', filter: 'id=eq.' + partnerId },
      () => {
        void queryClient.cancelQueries({ queryKey: keys.partner(id) });
        queryClient.removeQueries({ queryKey: keys.partner(id) });
        void queryClient.cancelQueries({ queryKey: keys.partnerDetails(id) });
        queryClient.removeQueries({ queryKey: keys.partnerDetails(id) });
        void queryClient.invalidateQueries({ queryKey: ['partner-profile', partnerId] });
      },
    );
    if (includeSummaries)
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'daily_summaries',
          filter: 'user_id=eq.' + partnerId,
        },
        () => void queryClient.invalidateQueries({ queryKey: keys.partner(id) }),
      );
    if (includePenalties)
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_penalties',
          filter: 'user_id=eq.' + partnerId,
        },
        () =>
          void queryClient.invalidateQueries({
            queryKey: [...keys.partner(id), partnerId, 'penalties'],
          }),
      );
    if (includePenalties)
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'penalty_cards',
          filter: 'created_by=eq.' + partnerId,
        },
        () => void queryClient.invalidateQueries({ queryKey: keys.cards(id) }),
      );
    if (includeWindows)
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'penalty_windows',
          filter: 'user_id=eq.' + partnerId,
        },
        () =>
          void queryClient.invalidateQueries({
            queryKey: [...keys.partner(id), partnerId, 'windows'],
          }),
      );
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    active,
    foreground,
    visible,
    id,
    partnerId,
    includeSummaries,
    includePenalties,
    includeWindows,
  ]);
  useEffect(() => {
    if (!visible) {
      void queryClient.cancelQueries({ queryKey: keys.partner(id) });
      queryClient.removeQueries({ queryKey: keys.partner(id) });
      void queryClient.cancelQueries({ queryKey: keys.partnerDetails(id) });
      queryClient.removeQueries({ queryKey: keys.partnerDetails(id) });
    }
  }, [id, visible]);
  const summaries = useQuery({
    queryKey: [
      ...keys.partner(id),
      partnerId,
      summaryRange === 'today' ? 'summaries-today' : 'summaries',
    ],
    queryFn: ({ signal }) =>
      summaryRange === 'today'
        ? getPartnerSummaryToday(partnerId!, today(), signal)
        : getPartnerSummaries(partnerId!, signal),
    enabled: active && visible && includeSummaries,
    gcTime: 0,
  });
  const penalties = useQuery({
    queryKey: [...keys.partner(id), partnerId, 'penalties'],
    queryFn: ({ signal }) => getPenalties(partnerId!, signal),
    enabled: active && visible && includePenalties,
    gcTime: 0,
  });
  const windows = useQuery({
    queryKey: [...keys.partner(id), partnerId, 'windows'],
    queryFn: ({ signal }) => getWindows(partnerId!, signal),
    enabled: active && visible && includeWindows,
    gcTime: 0,
    retry: false,
  });
  const state = !enabled
    ? 'disabled'
    : pairing.isPending
      ? 'loading'
      : pairing.error || profile.error
        ? 'error'
        : !pair
          ? 'no_partnership'
          : pair.status === 'pending'
            ? 'pending'
            : profile.isPending
              ? 'loading'
              : !profile.data?.share_with_partner || !profile.data?.partner_space_enabled
                ? 'not_shared'
                : 'visible';
  return {
    state,
    pairing,
    profile: visible ? profile.data : undefined,
    partnerId: visible ? partnerId : null,
    summaries: visible ? summaries.data : undefined,
    penalties: visible ? penalties.data : undefined,
    windows: visible ? windows.data : undefined,
    loading:
      visible &&
      ((includeSummaries && summaries.isPending) || (includePenalties && penalties.isPending)),
    error:
      pairing.error ||
      profile.error ||
      (visible
        ? (includeSummaries && summaries.error) ||
          (includePenalties && penalties.error) ||
          windows.error
        : null),
    retry: () => {
      void pairing.refetch();
      if (partnerId) void profile.refetch();
      if (visible) {
        if (includeSummaries) void summaries.refetch();
        if (includePenalties) void penalties.refetch();
        if (includeWindows) void windows.refetch();
      }
    },
  };
}
