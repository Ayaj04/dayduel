import { supabase } from '../lib/supabase';
import { today, shiftDate, weekStart } from '../lib/dates';
import type { HistoryOverview, Summary } from '../types/db';
import type { DareReasonSummary } from '../lib/dareReasons';
import { bestStreak, streak } from '../lib/scoring';
export async function getAllSummaries(userId: string, signal?: AbortSignal): Promise<Summary[]> {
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
export async function getDareReasonSummaries(
  userId: string,
  dates: string[],
  signal?: AbortSignal,
): Promise<DareReasonSummary[]> {
  const unique = [...new Set(dates)].sort();
  if (!unique.length) return [];
  const batches: string[][] = [];
  for (let index = 0; index < unique.length; index += 40)
    batches.push(unique.slice(index, index + 40));
  const pages = await Promise.all(
    batches.map(async (batch) => {
      let query = supabase
        .from('daily_summaries')
        .select('summary_date,day_status,is_closed,goals_total,goals_met,breakdown')
        .eq('user_id', userId)
        .in('summary_date', batch)
        .limit(batch.length);
      if (signal) query = query.abortSignal(signal);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    }),
  );
  return pages.flat();
}
async function getSummariesRange(userId: string, start: string, end: string, signal?: AbortSignal) {
  let query = supabase
    .from('daily_summaries')
    .select('*')
    .eq('user_id', userId)
    .gte('summary_date', start)
    .lte('summary_date', end)
    .order('summary_date', { ascending: false });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function getHistoryView(
  userId: string,
  monthStart: string,
  monthEnd: string,
  currentDate: string,
  signal?: AbortSignal,
): Promise<{ summaries: Summary[]; overview: HistoryOverview }> {
  let overviewQuery = supabase.rpc('history_overview', {
    p_today: currentDate,
  });
  if (signal) overviewQuery = overviewQuery.abortSignal(signal);
  const { data: overview, error } = await overviewQuery;
  if (error) {
    // Older production schemas still work until the additive migration is applied.
    if (error.code !== 'PGRST202' && error.code !== '42883') throw error;
    const all = await getAllSummaries(userId, signal);
    return {
      summaries: all,
      overview: {
        current_streak: streak(all, currentDate),
        best_streak: bestStreak(all),
        excellent_days: all.filter(
          (s) => s.is_closed && s.scoring_version === 2 && s.base_score === 100,
        ).length,
        bonus_xp: all.reduce((sum, s) => sum + (s.reward_points ?? 0), 0),
      },
    };
  }
  const recentStart = shiftDate(weekStart(currentDate), -49);
  const [recent, month] = await Promise.all([
    getSummariesRange(userId, recentStart, currentDate, signal),
    getSummariesRange(userId, monthStart, monthEnd, signal),
  ]);
  return {
    summaries: [...new Map([...recent, ...month].map((row) => [row.summary_date, row])).values()],
    overview,
  };
}
export async function getSummaries(userId: string, signal?: AbortSignal): Promise<Summary[]> {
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
export const getPartnerSummaries = getSummaries;
export async function getPartnerSummaryToday(userId: string, date: string, signal?: AbortSignal) {
  return getSummariesRange(userId, date, date, signal);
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
