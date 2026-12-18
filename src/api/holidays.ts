import { supabase } from '../lib/supabase';
export async function getHolidays(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('holidays')
    .select('*')
    .eq('user_id', userId)
    .order('holiday_date');
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export async function scheduleHoliday(date: string) {
  const { error } = await supabase.rpc('schedule_holiday', { p_date: date });
  if (error) throw error;
}
export async function cancelHoliday(date: string) {
  const { error } = await supabase.rpc('cancel_holiday', { p_date: date });
  if (error) throw error;
}
