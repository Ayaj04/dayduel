import { supabase } from '../lib/supabase';

export async function partnerSpacePinQuestion() {
  const { data, error } = await supabase.rpc('partner_space_pin_question');
  if (error) throw error;
  return data;
}

export async function setupPartnerSpacePin(input: {
  accountPassword: string;
  pin: string;
  question: string;
  answer: string;
}) {
  const { error } = await supabase.rpc('setup_partner_space_pin', {
    p_account_password: input.accountPassword,
    p_pin: input.pin,
    p_question: input.question,
    p_answer: input.answer,
  });
  if (error) throw error;
}

export async function changePartnerSpacePin(answer: string, pin: string) {
  const { data, error } = await supabase.rpc('change_partner_space_pin', {
    p_answer: answer,
    p_new_pin: pin,
  });
  if (error) throw error;
  if (!data) throw new Error('Recovery answer did not match.');
}

export async function setPartnerSpaceEnabled(enabled: boolean, pin?: string) {
  const { data, error } = await supabase.rpc('set_partner_space_enabled', {
    p_enabled: enabled,
    p_pin: pin ?? null,
  });
  if (error) throw error;
  if (!data) throw new Error('Partner Space PIN is incorrect.');
}
