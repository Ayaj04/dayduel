import { supabase } from '../lib/supabase';
import { today } from '../lib/dates';
import { logValueSchema } from '../lib/validation';
export async function getLogs(userId: string, date: string) {
  const { data, error } = await supabase
    .from('logs')
    .select('*')
    .eq('user_id', userId)
    .eq('log_date', date)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
export async function addLog(
  userId: string,
  activityId: string,
  value: number,
  source: 'manual' | 'timer' = 'manual',
  note?: string,
) {
  logValueSchema.parse(value);
  const { error } = await supabase.from('logs').insert({
    user_id: userId,
    activity_id: activityId,
    log_date: today(),
    value,
    source,
    note: note?.trim() || null,
  });
  if (error) throw error;
}
export async function deleteLog(id: string, userId: string) {
  const { error } = await supabase
    .from('logs')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .eq('log_date', today());
  if (error) throw error;
}
