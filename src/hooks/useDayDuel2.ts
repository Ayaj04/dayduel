import { useQuery } from '@tanstack/react-query';
import { getProposals, getRewards, getRules, getTokens, getWindows } from '../api/dayduel2';
import { keys } from '../lib/query';
import { useUserId } from './useSession';

export function useDayDuel2() {
  const id = useUserId();
  const rules = useQuery({
    queryKey: keys.rules(),
    queryFn: getRules,
    enabled: !!id,
    retry: false,
  });
  const enabled = !!id && !!rules.data;
  const rewards = useQuery({ queryKey: keys.rewards(id), queryFn: () => getRewards(id), enabled });
  const windows = useQuery({ queryKey: keys.windows(id), queryFn: () => getWindows(id), enabled });
  const tokens = useQuery({ queryKey: keys.tokens(id), queryFn: () => getTokens(id), enabled });
  const proposals = useQuery({
    queryKey: keys.proposals(id),
    queryFn: () => getProposals(id),
    enabled,
  });
  return {
    rules,
    rewards,
    windows,
    tokens,
    proposals,
    availableTokens: tokens.data?.filter((t) => t.status === 'available') ?? [],
  };
}
