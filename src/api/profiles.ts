import { supabase } from '../lib/supabase';
import type { Profile } from '../types/db';
export async function getProfile(id: string, signal?: AbortSignal) {
  let query = supabase.from('profiles').select('*').eq('id', id);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}
export async function updateProfile(
  id: string,
  values: Partial<
    Pick<
      Profile,
      | 'username'
      | 'display_name'
      | 'avatar_emoji'
      | 'bio'
      | 'photo_path'
      | 'penalty_enabled'
      | 'share_activity_details'
    >
  >,
) {
  const { error } = await supabase.from('profiles').update(values).eq('id', id);
  if (error) throw error;
}
export async function completeOnboarding(input: {
  username: string;
  display_name: string;
  avatar?: string;
  timezone: string;
  targets: number[];
}) {
  const { error } = await supabase.rpc('complete_onboarding', {
    p_username: input.username,
    p_display_name: input.display_name,
    p_emoji: input.avatar ?? 'default',
    p_timezone: input.timezone,
    p_targets: input.targets,
  });
  if (error) throw error;
}
