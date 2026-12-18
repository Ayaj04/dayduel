import { supabase } from '../lib/supabase';
import type { PartnerGoalDetails } from '../types/db';

export async function getPartnerGoalDetails(
  ownerId: string,
  date: string,
  activityId: string,
  offset = 0,
  signal?: AbortSignal,
): Promise<PartnerGoalDetails> {
  let query = supabase.rpc('partner_goal_details', {
    p_owner: ownerId,
    p_date: date,
    p_activity: activityId,
    p_limit: 20,
    p_offset: offset,
  });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
