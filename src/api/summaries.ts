import { supabase } from '../lib/supabase';
import { today, shiftDate } from '../lib/dates';
import type { Summary } from '../types/db';
export async function getSummaries(userId: string, signal?: AbortSignal): Promise<Summary[]> {
  const rows: Summary[] = [];
  // Paginate so lifetime history is not silently truncated by PostgREST's row cap.
  for (let offset = 0; ; offset += 500) {
    let query = supabase
      .from('daily_summaries')
      .select('*')
      .eq('user_id', userId)
      .order('summary_date', { ascending: false })
      .range(offset, offset + 499);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
export async function getPartnerSummaries(
  userId: string,
  signal?: AbortSignal,
): Promise<Summary[]> {
  // Eight historical competition weeks, plus the active week. Fetch older
  // windows only when needed to calculate an uninterrupted current streak.
  const rows: Summary[] = [];
  let latest = today();
  for (;;) {
    const earliest = shiftDate(latest, -63);
    let query = supabase
      .from('daily_summaries')
      .select('*')
      .eq('user_id', userId)
      .gte('summary_date', earliest)
      .lte('summary_date', latest)
      .order('summary_date', { ascending: false });
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    const byDate = new Map(rows.map((row) => [row.summary_date, row]));
    let uninterrupted = true;
    for (let day = shiftDate(today(), -1); day >= earliest; day = shiftDate(day, -1)) {
      const status = byDate.get(day)?.day_status;
      if (status !== 'won' && status !== 'holiday') {
        uninterrupted = false;
        break;
      }
    }
    if (!uninterrupted) return rows;
    latest = shiftDate(earliest, -1);
  }
}
export async function recomputeDay(date: string) {
  const { data, error } = await supabase.rpc('recompute_day', { p_date: date });
  if (error) throw error;
  return data;
}
export async function closeDay(date: string) {
  const { data, error } = await supabase.rpc('close_day', { p_date: date });
  if (error) throw error;
  return data;
}
let scheduled: ReturnType<typeof setTimeout> | undefined;
let waiting: { resolve: () => void; reject: (error: unknown) => void }[] = [];
export function recomputeTodayDebounced(): Promise<void> {
  clearTimeout(scheduled);
  const result = new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }));
  scheduled = setTimeout(async () => {
    const batch = waiting;
    waiting = [];
    try {
      await recomputeDay(today());
      batch.forEach((w) => w.resolve());
    } catch (error) {
      batch.forEach((w) => w.reject(error));
    }
  }, 500);
  return result;
}
