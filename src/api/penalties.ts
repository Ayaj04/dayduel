import { supabase } from '../lib/supabase';
import type { DareCategory, Penalty } from '../types/db';
export async function getPenalties(userId: string, signal?: AbortSignal) {
  const pageSize = 500;
  const all: Penalty[] = [];
  // Supabase caps one response. Read every page so all-time partner counts
  // agree with the visible assigned snapshots, including long-lived accounts.
  for (let start = 0; ; start += pageSize) {
    let query = supabase
      .from('user_penalties')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(start, start + pageSize - 1);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}
export async function getHiddenCardIds(userId: string) {
  const { data, error } = await supabase
    .from('hidden_penalty_cards')
    .select('card_id')
    .eq('user_id', userId);
  if (error && (error.code === '42P01' || error.code === 'PGRST205')) return [];
  if (error) throw error;
  return data.map((row) => row.card_id);
}
export async function getCards(userId: string, includePartner: boolean) {
  let cardQuery = supabase.from('penalty_cards').select('*').order('created_at');
  if (!includePartner) cardQuery = cardQuery.or(`is_system.eq.true,created_by.eq.${userId}`);
  const [cards, hiddenIds] = await Promise.all([cardQuery, getHiddenCardIds(userId)]);
  if (cards.error) throw cards.error;
  const hidden = new Set(hiddenIds);
  return cards.data.filter((card) => !hidden.has(card.id));
}
export async function hideSystemCard(userId: string, cardId: string) {
  const { error } = await supabase
    .from('hidden_penalty_cards')
    .insert({ user_id: userId, card_id: cardId });
  if (error) throw error;
}
export async function deletePenalty(id: string, userId: string) {
  const { data, error } = await supabase
    .from('user_penalties')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Couldn't delete the dare. Please try again.");
}
export async function completePenalty(id: string, userId: string) {
  const { error } = await supabase
    .from('user_penalties')
    .update({ status: 'done', completed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}
export async function addCard(
  userId: string,
  title: string,
  description: string,
  category: DareCategory,
  sharedWithPartner = false,
) {
  if (!title.trim() || title.length > 100)
    throw new Error('Give your dare a title (up to 100 characters).');
  const { error } = await supabase.from('penalty_cards').insert({
    created_by: userId,
    title: title.trim(),
    description: description.trim() || null,
    category,
    is_system: false,
    shared_with_partner: sharedWithPartner,
  });
  if (error) throw error;
}
export async function editCard(
  cardId: string,
  userId: string,
  title: string,
  description: string,
  category: DareCategory,
  sharedWithPartner: boolean,
) {
  if (title.trim().length < 3 || title.trim().length > 100 || description.length > 500)
    throw new Error('Enter a title of 3–100 characters and a short description.');
  const { data, error } = await supabase
    .from('penalty_cards')
    .update({
      title: title.trim(),
      description: description.trim() || null,
      category,
      shared_with_partner: sharedWithPartner,
    })
    .eq('id', cardId)
    .eq('created_by', userId)
    .eq('is_system', false)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Could not update this card.');
}
export async function deleteCard(id: string, userId: string) {
  const { data, error } = await supabase
    .from('penalty_cards')
    .delete()
    .eq('id', id)
    .eq('created_by', userId)
    .eq('is_system', false)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Couldn't delete the dare. Please try again.");
}
export async function givePartnerDare(sourceDate: string, cardId: string) {
  const { error } = await supabase.rpc('give_partner_dare', {
    p_source_date: sourceDate,
    p_card_id: cardId,
  });
  if (error) throw error;
}
