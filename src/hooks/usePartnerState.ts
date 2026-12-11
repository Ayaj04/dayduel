import { useQuery } from '@tanstack/react-query';
import { getPartnership } from '../api/partnership';
import { getProfile } from '../api/profiles';
import { getSummaries } from '../api/summaries';
import { getPenalties } from '../api/penalties';
import { keys } from '../lib/query';
import { useLockStore } from '../store/lockStore';
import { useUserId } from './useSession';
import { useProfile } from './useProfile';
export function usePartnerState() {
  const id = useUserId(),
    enabled = useProfile().data?.partner_space_enabled ?? false,
    unlocked = useLockStore((s) => s.unlocked);
  const pairing = useQuery({
    queryKey: keys.partnership(id),
    queryFn: () => getPartnership(id),
    enabled: !!id && enabled,
  });
  const pair = pairing.data;
  const partnerId =
    pair?.status === 'active'
      ? pair.requester_id === id
        ? pair.partner_id
        : pair.requester_id
      : null;
  // Only the partner profile is fetched before unlock, never summaries or dares.
  const profile = useQuery({
    queryKey: ['partner-profile', partnerId],
    queryFn: () => getProfile(partnerId!),
    enabled: enabled && !!partnerId,
    staleTime: 0,
  });
  const visible = enabled && !!partnerId && !!profile.data && unlocked;
  const summaries = useQuery({
    queryKey: [...keys.partner(id), partnerId, 'summaries'],
    queryFn: ({ signal }) => getSummaries(partnerId!, signal),
    enabled: visible,
    gcTime: 0,
  });
  const penalties = useQuery({
    queryKey: [...keys.partner(id), partnerId, 'penalties'],
    queryFn: ({ signal }) => getPenalties(partnerId!, signal),
    enabled: visible,
    gcTime: 0,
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
              : !unlocked
                ? 'locked'
                : 'visible';
  return {
    state,
    pairing,
    profile: profile.data,
    summaries: visible ? summaries.data : undefined,
    penalties: visible ? penalties.data : undefined,
    loading: visible && (summaries.isPending || penalties.isPending),
    error: pairing.error || profile.error || (visible ? summaries.error || penalties.error : null),
    retry: () => {
      void pairing.refetch();
      if (partnerId) void profile.refetch();
      if (visible) {
        void summaries.refetch();
        void penalties.refetch();
      }
    },
  };
}
