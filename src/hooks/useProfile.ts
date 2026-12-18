import { useQuery } from '@tanstack/react-query';
import { getProfile } from '../api/profiles';
import { keys, freshness } from '../lib/query';
import { useUserId } from './useSession';
export function useProfile() {
  const id = useUserId();
  return useQuery({
    queryKey: keys.profile(id),
    queryFn: ({ signal }) => getProfile(id, signal),
    enabled: !!id,
    staleTime: freshness.profile,
  });
}
