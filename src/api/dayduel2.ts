import { supabase } from '../lib/supabase';

export async function getRules() {
  const { data, error } = await supabase
    .from('dayduel_rules')
    .select('*')
    .eq('singleton', true)
    .single();
  if (error) throw error;
  return data;
}
export async function getRewards(userId: string) {
  const { data, error } = await supabase
    .from('performance_rewards')
    .select('*')
    .eq('user_id', userId)
    .order('summary_date', { ascending: false });
  if (error) throw error;
  return data;
}
export async function getWindows(userId: string) {
  const { data, error } = await supabase
    .from('penalty_windows')
    .select('*')
    .eq('user_id', userId)
    .order('source_date', { ascending: false });
  if (error) throw error;
  return data;
}
export async function getTokens(userId: string) {
  const { data, error } = await supabase
    .from('dare_choice_tokens')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
export async function getProposals(userId: string) {
  const { data, error } = await supabase
    .from('personal_dare_proposals')
    .select('*')
    .or(`recipient_id.eq.${userId},proposer_id.eq.${userId}`)
    .order('created_at', { ascending: false });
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
