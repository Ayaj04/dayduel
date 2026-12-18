import { supabase } from '../lib/supabase';

export async function getRules(signal?: AbortSignal) {
  let query = supabase.from('dayduel_rules').select('*').eq('singleton', true);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.single();
  if (error) throw error;
  return data;
}
export async function getRewards(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('performance_rewards')
    .select('user_id,summary_date,status,reward_type,claim_deadline,claimed_at')
    .eq('user_id', userId)
    .eq('status', 'eligible')
    .order('summary_date', { ascending: false })
    .limit(20);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export async function getWindows(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('penalty_windows')
    .select(
      'user_id,source_date,assignment_deadline,status,assignment_source,assigned_by,assigned_at,created_at',
    )
    .eq('user_id', userId)
    .eq('status', 'awaiting_partner_assignment')
    .order('source_date', { ascending: false })
    .limit(25);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export async function getTokens(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('dare_choice_tokens')
    .select('id,owner_id,earned_date,status,created_at')
    .eq('owner_id', userId)
    .eq('status', 'available')
    .order('created_at', { ascending: false })
    .limit(25);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export async function getProposals(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('personal_dare_proposals')
    .select(
      'id,recipient_id,source_date,proposer_id,token_id,title,description,status,created_at,decided_at',
    )
    .eq('recipient_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(25);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export async function claimReward(date: string, type: 'xp' | 'token') {
  const { data, error } = await supabase.rpc('claim_performance_reward', {
    p_date: date,
    p_type: type,
  });
  if (error) throw error;
  return data;
}
export async function confirmZero(activityId: string) {
  const { data, error } = await supabase.rpc('confirm_zero_activity', {
    p_activity_id: activityId,
  });
  if (error) throw error;
  return data;
}
export async function proposePersonalDare(
  sourceDate: string,
  tokenId: string,
  title: string,
  description: string,
) {
  const { data, error } = await supabase.rpc('propose_personal_dare', {
    p_source_date: sourceDate,
    p_token_id: tokenId,
    p_title: title,
    p_description: description,
  });
  if (error) throw error;
  return data;
}
export async function respondPersonalDare(proposalId: string, accept: boolean) {
  const { error } = await supabase.rpc('respond_personal_dare', {
    p_proposal_id: proposalId,
    p_accept: accept,
  });
  if (error) throw error;
}
export async function reconcileDayDuel2() {
  const { error } = await supabase.rpc('reconcile_my_dayduel2');
  if (error && error.code !== 'PGRST202') throw error;
}
