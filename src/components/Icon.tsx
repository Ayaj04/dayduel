import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme/tokens';
export type IconName =
  | 'today'
  | 'duel'
  | 'history'
  | 'dares'
  | 'settings'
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
  | 'social'
  | 'play'
  | 'lock'
  | 'back'
  | 'next'
  | 'check'
  | 'plus'
  | 'trash'
  | 'copy';
const paths: Record<IconName, string> = {
  today:
    'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2',
  duel: 'm4 3 14 14m-2-1 4-4m-8 8 4-4m-1-1 5 5M20 3 6 17m2-1-4-4m8 8-4-4m1-1-5 5',
  history: 'M5 20V12m7 8V4m7 16V8',
  dares: 'm13 2-9 12h7l-1 8 10-13h-8z',
  settings:
    'm9 3 1-1h4l1 3 3 1 3 1v4l-2 2 1 3-2 3-3-1-2 3H9l-1-3-3-1-3-2v-4l2-2-1-3 2-3 3 1z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  study: 'M12 5C8 2 4 3 2 4v16c3-2 6-2 10 0 4-2 7-2 10 0V4c-2-1-6-2-10 1zm0 0v15',
  exercise: 'M7 9h10M7 15h10M3 7h4v10H3zM17 7h4v10h-4zM1 10v4m22-4v4',
  food: 'M5 3v6m4-6v6M3 3v5a4 4 0 0 0 8 0V3M7 12v10M20 3c-4 3-4 9-4 10h4m0-10v19',
  gaming:
    'M7 6h10c4 0 6 14 2 14-2 0-3-4-4-4H9c-1 0-2 4-4 4C1 20 3 6 7 6zm-1 5h4m-2-2v4m8-3h.01m2 3h.01',
  extracurricular: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  health:
    'M20.8 8.5c0 5-8.8 11.5-8.8 11.5S3.2 13.5 3.2 8.5a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2zM6 12h3l1.5-2 2.5 4 1.5-2H18',
  work: 'M3 8h18v13H3zM8 8V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3M3 13h18M10 13v2h4v-2',
  reading:
    'M12 5C8 3 5 3 2 5v15c3-2 6-2 10 0 4-2 7-2 10 0V5c-3-2-6-2-10 0zm0 0v15M5 9h4m-4 3h4m6-3h4m-4 3h4',
  mindfulness:
    'M12 3c3 4 3 8 0 11-3-3-3-7 0-11zM4 9c5 0 8 2 8 5-5 1-8-1-8-5zm16 0c-5 0-8 2-8 5 5 1 8-1 8-5zM3 17c5 0 8 2 9 4 1-2 4-4 9-4',
  sleep: 'M19 18A8 8 0 0 1 7 6a8 8 0 1 0 12 12zM18 3v4m-2-2h4',
  creative: 'M4 20c2 0 3-1 3-3 0-1 1-2 2-2l8-10a2 2 0 0 1 3 3L10 18c-1 1-2 2-3 2H4zM14 8l4 4',
  chores: 'M13 3l7 7M11 5l8 8M3 21l10-10M2 21h8l4-4-7-7-5 5z',
  social:
    'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6M2 20v-2a6 6 0 0 1 12 0v2H2zm14-6a5 5 0 0 1 6 5v1h-6',
  play: 'm7 3 14 9-14 9z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v12H5zM12 15v3',
  back: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  check: 'm4 12 5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  copy: 'M8 8h13v13H8zM16 8V3H3v13h5',
};
export function Icon({
  name,
  color = colors.textMuted,
  size = 24,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={paths[name]}
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
