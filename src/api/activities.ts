import { supabase } from '../lib/supabase';
import type { Activity } from '../types/db';
export async function getActivities(id: string, signal?: AbortSignal) {
  let query = supabase
    .from('activities')
    .select('*')
    .eq('user_id', id)
    .order('sort_order')
    .order('created_at');
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export type GoalInput = Pick<
  Activity,
  'name' | 'category' | 'unit' | 'direction' | 'daily_target' | 'points_weight' | 'is_active'
>;
export async function saveActivity(userId: string, input: GoalInput, id?: string) {
  const result = id
    ? await supabase.from('activities').update(input).eq('id', id).eq('user_id', userId)
    : await supabase.from('activities').insert({ ...input, user_id: userId, sort_order: 10 });
  if (result.error) throw result.error;
}
export async function archiveActivity(id: string, userId: string) {
  const { error } = await supabase
    .from('activities')
    .update({ is_active: false })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}
export async function getTimeGoalChangesUsed(activityId: string) {
  const { data, error } = await supabase.rpc('time_goal_changes_used', {
    p_activity_id: activityId,
  });
  if (error) throw error;
  return data;
}
