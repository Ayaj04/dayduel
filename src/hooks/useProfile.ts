import { useQuery } from '@tanstack/react-query';
import { getProfile } from '../api/profiles';
import { keys } from '../lib/query';
import { useUserId } from './useSession';
export function useProfile() {
  const id = useUserId();
  return useQuery({ queryKey: keys.profile(id), queryFn: () => getProfile(id), enabled: !!id });
}
