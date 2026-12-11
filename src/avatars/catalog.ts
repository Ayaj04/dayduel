import type { Category } from '../types/db';

export const SOUTH_ASIAN_AVATAR = 'south_asian_kurta_v1';
export const SOUTH_ASIAN_AVATAR_2 = 'south_asian_second_v1';
export type AvatarId = typeof SOUTH_ASIAN_AVATAR | typeof SOUTH_ASIAN_AVATAR_2;
export const avatarChoices = [SOUTH_ASIAN_AVATAR, SOUTH_ASIAN_AVATAR_2] as const;
export const hasCharacterAvatar = (value?: string | null): value is AvatarId =>
  value === SOUTH_ASIAN_AVATAR || value === SOUTH_ASIAN_AVATAR_2;

// Pixel bounds in the supplied 1536 x 1024 sticker sheet. Labels are excluded.
export const stickers = {
  portrait: { label: 'Portrait', frame: [0, 0, 253, 313] },
  standing: { label: 'Standing', frame: [278, 45, 101, 239] },
  handsInPocket: { label: 'Hands in pocket', frame: [389, 47, 104, 237] },
  walking: { label: 'Walking', frame: [510, 47, 133, 237] },
  thumbsUp: { label: 'Thumbs up', frame: [660, 58, 143, 226] },
  pointing: { label: 'Pointing', frame: [806, 47, 121, 237] },
  sittingChair: { label: 'Sitting on chair', frame: [941, 47, 133, 237] },
  sittingFloor: { label: 'Sitting on floor', frame: [1073, 83, 165, 201] },
  thinking: { label: 'Thinking', frame: [1238, 69, 147, 215] },
  relaxing: { label: 'Relaxing', frame: [1382, 75, 154, 209] },
  studying: { label: 'Studying', frame: [3, 391, 184, 151] },
  onLaptop: { label: 'Working on laptop', frame: [189, 395, 165, 147] },
  coding: { label: 'Coding', frame: [351, 394, 146, 148] },
  focusMode: { label: 'Focus mode', frame: [496, 395, 144, 147] },
  burnout: { label: 'Tired', frame: [629, 420, 132, 122] },
  procrastinating: { label: 'Procrastinating', frame: [769, 402, 192, 140] },
  scrolling: { label: 'Scrolling', frame: [958, 399, 124, 143] },
  gaming: { label: 'Gaming', frame: [1081, 394, 150, 148] },
  bingeWatching: { label: 'Binge watching', frame: [1234, 399, 167, 143] },
  daydreaming: { label: 'Daydreaming', frame: [1400, 363, 136, 179] },
  workout: { label: 'Workout', frame: [1, 648, 213, 135] },
  strengthTraining: { label: 'Strength training', frame: [219, 622, 154, 161] },
  weightLifting: { label: 'Weight lifting', frame: [371, 615, 202, 168] },
  running: { label: 'Running', frame: [565, 648, 147, 135] },
  cycling: { label: 'Cycling', frame: [715, 616, 161, 167] },
  cricket: { label: 'Cricket', frame: [877, 610, 157, 173] },
  football: { label: 'Football', frame: [1034, 627, 149, 156] },
  badminton: { label: 'Badminton', frame: [1181, 617, 184, 166] },
  sportsWin: { label: 'Sports win', frame: [1373, 620, 163, 163] },
  happy: { label: 'Happy', frame: [0, 874, 109, 112] },
  excited: { label: 'Excited', frame: [104, 869, 111, 117] },
  proud: { label: 'Proud', frame: [212, 879, 110, 107] },
  focused: { label: 'Focused', frame: [318, 889, 108, 97] },
  stressed: { label: 'Stressed', frame: [426, 876, 110, 110] },
  frustrated: { label: 'Frustrated', frame: [531, 885, 111, 101] },
  confused: { label: 'Confused', frame: [638, 880, 112, 106] },
  surprised: { label: 'Surprised', frame: [744, 873, 118, 113] },
  sleepy: { label: 'Sleepy', frame: [859, 888, 105, 98] },
  relaxed: { label: 'Relaxed', frame: [962, 879, 104, 107] },
  goalDone: { label: 'Goal done', frame: [1067, 870, 133, 116] },
  streak: { label: 'Streak', frame: [1197, 878, 137, 108] },
  teamPartner: { label: 'Team and partner', frame: [1324, 867, 212, 119] },
} as const;

export type StickerPose = keyof typeof stickers;

export const stickerGroups: { title: string; poses: StickerPose[] }[] = [
  {
    title: 'Everyday',
    poses: [
      'standing',
      'handsInPocket',
      'walking',
      'thumbsUp',
      'pointing',
      'sittingChair',
      'sittingFloor',
      'thinking',
      'relaxing',
    ],
  },
  { title: 'Work and study', poses: ['studying', 'onLaptop', 'coding', 'focusMode', 'burnout'] },
  {
    title: 'Fun and rest',
    poses: ['procrastinating', 'scrolling', 'gaming', 'bingeWatching', 'daydreaming'],
  },
  {
    title: 'Fitness and sports',
    poses: [
      'workout',
      'strengthTraining',
      'weightLifting',
      'running',
      'cycling',
      'cricket',
      'football',
      'badminton',
      'sportsWin',
    ],
  },
  {
    title: 'Reactions',
    poses: [
      'happy',
      'excited',
      'proud',
      'focused',
      'stressed',
      'frustrated',
      'confused',
      'surprised',
      'sleepy',
      'relaxed',
    ],
  },
  { title: 'Wins together', poses: ['goalDone', 'streak', 'teamPartner'] },
];

export function poseForGoal(category: Category, completed: boolean, name = ''): StickerPose {
  if (completed)
    return category === 'exercise' || category === 'extracurricular' ? 'sportsWin' : 'goalDone';
  const activity = name.toLowerCase();
  const namedPoses: { pattern: RegExp; pose: StickerPose }[] = [
    { pattern: /badminton/, pose: 'badminton' },
    { pattern: /cricket/, pose: 'cricket' },
    { pattern: /football|soccer/, pose: 'football' },
    { pattern: /cycl|bik(e|ing)/, pose: 'cycling' },
    { pattern: /run|jog|sprint/, pose: 'running' },
    { pattern: /weight.?lift|bench.?press/, pose: 'weightLifting' },
    { pattern: /strength|dumbbell/, pose: 'strengthTraining' },
    { pattern: /code|program|software/, pose: 'coding' },
    { pattern: /laptop|computer/, pose: 'onLaptop' },
    { pattern: /read|book/, pose: 'studying' },
    { pattern: /sleep|nap/, pose: 'sleepy' },
    { pattern: /meditat|breath|yoga/, pose: 'relaxed' },
    { pattern: /video|movie|watch/, pose: 'bingeWatching' },
    { pattern: /scroll|social media/, pose: 'scrolling' },
    { pattern: /walk/, pose: 'walking' },
  ];
  for (const { pattern, pose } of namedPoses) if (pattern.test(activity)) return pose;
  const byCategory: Record<Category, StickerPose> = {
    study: 'studying',
    exercise: 'workout',
    food: 'happy',
    gaming: 'gaming',
    extracurricular: 'badminton',
    health: 'strengthTraining',
    work: 'onLaptop',
    reading: 'studying',
    mindfulness: 'focusMode',
    sleep: 'sleepy',
    creative: 'coding',
    chores: 'standing',
    social: 'teamPartner',
  };
  return byCategory[category];
}

export function poseForToday(input: {
  holiday: boolean;
  pendingDares: number;
  allGoalsMet: boolean;
  streak: number;
  hour: number;
}): StickerPose {
  if (input.holiday) return 'relaxing';
  if (input.allGoalsMet) return 'goalDone';
  if (input.pendingDares > 0) return 'surprised';
  if (input.streak >= 3) return 'streak';
  if (input.hour < 12) return 'standing';
  if (input.hour < 18) return 'focusMode';
  return 'thinking';
}
