import { useQuery } from '@tanstack/react-query';
import { getPartnership } from '../api/partnership';
import { getProfile } from '../api/profiles';
import { getSummaries } from '../api/summaries';
import { getPenalties } from '../api/penalties';
import { getWindows } from '../api/dayduel2';
import { keys } from '../lib/query';
import { canViewPartnerStats } from '../lib/partnerVisibility';
import { useUserId } from './useSession';
import { useProfile } from './useProfile';
export function usePartnerState() {
  const id = useUserId(),
    enabled = useProfile().data?.partner_space_enabled ?? false;
  const pairing = useQuery({
    queryKey: keys.partnership(id),
    queryFn: ({ signal }) => getPartnership(id, signal),
    enabled: !!id && enabled,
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
    enabled: enabled && !!partnerId,
    staleTime: 0,
  });
  const visible = canViewPartnerStats(
    enabled,
    !!partnerId,
    !!profile.data?.share_with_partner && !!profile.data?.partner_space_enabled,
  );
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
  const windows = useQuery({
    queryKey: [...keys.partner(id), partnerId, 'windows'],
    queryFn: () => getWindows(partnerId!),
    enabled: visible,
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
    loading: visible && (summaries.isPending || penalties.isPending),
    error: pairing.error || profile.error || (visible ? summaries.error || penalties.error : null),
    retry: () => {
      void pairing.refetch();
      if (partnerId) void profile.refetch();
      if (visible) {
        void summaries.refetch();
        void penalties.refetch();
        void windows.refetch();
      }
    },
  };
}
