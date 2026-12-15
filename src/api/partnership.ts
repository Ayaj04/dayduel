import { supabase } from '../lib/supabase';
export async function getPartnership(userId: string, signal?: AbortSignal) {
  let query = supabase
    .from('partnerships')
    .select('*')
    .or(`requester_id.eq.${userId},partner_id.eq.${userId}`)
    .in('status', ['pending', 'active']);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}
export async function createInvite() {
  const { data, error } = await supabase.rpc('create_invite');
  if (error) throw error;
  return data;
}
export async function redeemInvite(code: string) {
  const { error } = await supabase.rpc('redeem_invite', { p_code: code });
  if (error) throw error;
}
export async function endPartnership() {
  const { error } = await supabase.rpc('end_partnership');
  if (error) throw error;
}
