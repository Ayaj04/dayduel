import { setPartnerSpaceEnabled } from '../api/partnerSpace';
import { keys, queryClient } from './query';
import type { Profile } from '../types/db';

export async function changePartnerSpace(userId: string, enabled: boolean, pin?: string) {
  await setPartnerSpaceEnabled(enabled, pin);
  queryClient.setQueryData<Profile | null>(keys.profile(userId), (profile) =>
    profile ? { ...profile, partner_space_enabled: enabled } : profile,
  );
  if (!enabled) {
    await queryClient.cancelQueries({ queryKey: ['partner'] });
    await queryClient.cancelQueries({ queryKey: ['partner-profile'] });
    await queryClient.cancelQueries({ queryKey: ['partnership'] });
    queryClient.removeQueries({ queryKey: ['partner'] });
    await queryClient.cancelQueries({ queryKey: ['partner-details'] });
    queryClient.removeQueries({ queryKey: ['partner-details'] });
    queryClient.removeQueries({ queryKey: ['partner-profile'] });
    queryClient.removeQueries({ queryKey: ['partnership'] });
    await queryClient.cancelQueries({ queryKey: keys.cards(userId) });
    queryClient.removeQueries({ queryKey: keys.cards(userId) });
  }
  await queryClient.invalidateQueries({ queryKey: keys.profile(userId) });
}
