import { useQuery } from '@tanstack/react-query';
import { getProposals, getRewards, getRules, getTokens, getWindows } from '../api/dayduel2';
import { keys, freshness } from '../lib/query';
import { useUserId } from './useSession';

export function useDayDuel2({
  active = true,
  rewards = true,
  windows = true,
  tokens = true,
  proposals = true,
}: {
  active?: boolean;
  rewards?: boolean;
  windows?: boolean;
  tokens?: boolean;
  proposals?: boolean;
} = {}) {
  const id = useUserId();
  const rules = useQuery({
    queryKey: keys.rules(),
    queryFn: ({ signal }) => getRules(signal),
    enabled: !!id && active,
    staleTime: freshness.catalog,
    retry: false,
  });
  const enabled = !!id && active && !!rules.data;
  const rewardsQuery = useQuery({
    queryKey: keys.rewards(id),
    queryFn: ({ signal }) => getRewards(id, signal),
    enabled: enabled && rewards,
  });
  const windowsQuery = useQuery({
    queryKey: keys.windows(id),
    queryFn: ({ signal }) => getWindows(id, signal),
    enabled: enabled && windows,
  });
  const tokensQuery = useQuery({
    queryKey: keys.tokens(id),
    queryFn: ({ signal }) => getTokens(id, signal),
    enabled: enabled && tokens,
  });
  const proposalsQuery = useQuery({
    queryKey: keys.proposals(id),
    queryFn: ({ signal }) => getProposals(id, signal),
    enabled: enabled && proposals,
  });
  return {
    rules,
    rewards: rewardsQuery,
    windows: windowsQuery,
    tokens: tokensQuery,
    proposals: proposalsQuery,
    availableTokens: tokensQuery.data?.filter((t) => t.status === 'available') ?? [],
  };
}
