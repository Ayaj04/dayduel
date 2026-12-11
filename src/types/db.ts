export type Category =
  | 'study'
  | 'exercise'
  | 'food'
  | 'gaming'
  | 'extracurricular'
  | 'health'
  | 'work'
  | 'reading'
  | 'mindfulness'
  | 'sleep'
  | 'creative'
  | 'chores'
  | 'social';
export type Unit = 'minutes' | 'count' | 'boolean';
export type Direction = 'at_least' | 'at_most';
export type DayStatus = 'open' | 'won' | 'partial' | 'missed' | 'holiday';
export type DareCategory = 'fitness' | 'study' | 'fun' | 'social';
export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_emoji: string;
  bio: string;
  photo_path: string | null;
  timezone: string;
  share_with_partner: boolean;
  penalty_enabled: boolean;
  partner_space_enabled: boolean;
  last_closed_date: string | null;
  created_at: string;
}
export interface Activity {
  id: string;
  user_id: string;
  name: string;
  category: Category;
  unit: Unit;
  direction: Direction;
  daily_target: number;
  points_weight: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}
export interface Log {
  id: string;
  user_id: string;
  activity_id: string;
  log_date: string;
  value: number;
  note: string | null;
  source: 'manual' | 'timer';
  created_at: string;
}
export interface Breakdown {
  activity_id: string;
  name: string;
  category: Category;
  unit: Unit;
  direction: Direction;
  target: number;
  value: number;
  met: boolean;
  points: number;
}
export interface Summary {
  user_id: string;
  summary_date: string;
  points: number;
  goals_total: number;
  goals_met: number;
  day_status: DayStatus;
  is_closed: boolean;
  breakdown: Breakdown[];
  updated_at: string;
}
export interface Partnership {
  id: string;
  requester_id: string;
  partner_id: string | null;
  invite_code: string;
  status: 'pending' | 'active' | 'ended';
  created_at: string;
  ended_at: string | null;
}
export interface PenaltyCard {
  id: string;
  title: string;
  description: string | null;
  category: DareCategory;
  is_system: boolean;
  created_by: string | null;
  created_at: string;
}
export interface HiddenPenaltyCard {
  user_id: string;
  card_id: string;
  created_at: string;
}
export interface Penalty {
  id: string;
  user_id: string;
  card_id: string | null;
  title: string;
  description: string | null;
  source_date: string;
  due_date: string;
  status: 'pending' | 'done';
  completed_at: string | null;
  created_at: string;
  assigned_by: string | null;
}
export interface Holiday {
  user_id: string;
  holiday_date: string;
  created_at: string;
}
type Shape<T> = { [K in keyof T]: T[K] };
type Table<Row, Insert> = {
  Row: Shape<Row>;
  Insert: Shape<Insert>;
  Update: Partial<Shape<Insert>>;
  Relationships: [];
};
type NewActivity = Pick<Activity, 'user_id' | 'name' | 'category' | 'unit' | 'daily_target'> &
  Partial<Activity>;
export interface Database {
  public: {
    Tables: {
      profiles: Table<
        Profile,
        Pick<Profile, 'id' | 'username' | 'display_name'> & Partial<Profile>
      >;
      activities: Table<Activity, NewActivity>;
      logs: Table<Log, Pick<Log, 'user_id' | 'activity_id' | 'log_date' | 'value'> & Partial<Log>>;
      partnerships: Table<
        Partnership,
        Pick<Partnership, 'requester_id' | 'invite_code'> & Partial<Partnership>
      >;
      daily_summaries: Table<Summary, Summary>;
      penalty_cards: Table<PenaltyCard, Pick<PenaltyCard, 'title'> & Partial<PenaltyCard>>;
      hidden_penalty_cards: Table<
        HiddenPenaltyCard,
        Pick<HiddenPenaltyCard, 'user_id' | 'card_id'> & Partial<HiddenPenaltyCard>
      >;
      user_penalties: Table<Penalty, Penalty>;
      holidays: Table<Holiday, Pick<Holiday, 'user_id' | 'holiday_date'> & Partial<Holiday>>;
    };
    Views: { [_ in never]: never };
    Functions: {
      create_invite: { Args: Record<string, never>; Returns: string };
      redeem_invite: { Args: { p_code: string }; Returns: undefined };
      end_partnership: { Args: Record<string, never>; Returns: undefined };
      recompute_day: { Args: { p_date: string }; Returns: Summary };
      close_day: { Args: { p_date: string }; Returns: Summary };
      complete_onboarding: {
        Args: {
          p_username: string;
          p_display_name: string;
          p_emoji: string;
          p_timezone: string;
          p_targets: number[];
        };
        Returns: undefined;
      };
      schedule_holiday: { Args: { p_date: string }; Returns: undefined };
      cancel_holiday: { Args: { p_date: string }; Returns: undefined };
      time_goal_changes_used: { Args: { p_activity_id: string }; Returns: number };
      give_partner_dare: { Args: { p_source_date: string; p_card_id: string }; Returns: undefined };
      partner_space_pin_question: { Args: Record<string, never>; Returns: string | null };
      setup_partner_space_pin: {
        Args: { p_account_password: string; p_pin: string; p_question: string; p_answer: string };
        Returns: undefined;
      };
      change_partner_space_pin: {
        Args: { p_answer: string; p_new_pin: string };
        Returns: boolean;
      };
      set_partner_space_enabled: {
        Args: { p_enabled: boolean; p_pin?: string | null };
        Returns: boolean;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
