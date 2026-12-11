import { setPartnerSpaceEnabled } from '../api/partnerSpace';
import { keys, queryClient } from './query';
import { useLockStore } from '../store/lockStore';

export async function changePartnerSpace(userId: string, enabled: boolean, pin?: string) {
  await setPartnerSpaceEnabled(enabled, pin);
  if (!enabled) {
    useLockStore.getState().lock();
    await queryClient.cancelQueries({ queryKey: ['partner'] });
    queryClient.removeQueries({ queryKey: ['partner'] });
    queryClient.removeQueries({ queryKey: ['partner-profile'] });
    queryClient.removeQueries({ queryKey: ['partnership'] });
  }
  await queryClient.invalidateQueries({ queryKey: keys.profile(userId) });
}
