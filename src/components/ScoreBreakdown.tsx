import { View } from 'react-native';
import { Card, T, layout } from './ui';
import { colors } from '../theme/tokens';
import type { Summary } from '../types/db';

export function ScoreBreakdown({ summary }: { summary: Summary }) {
  if (summary.scoring_version !== 2) return null;
  const rows = [
    ['Goal progress', `${Number(summary.progress_points).toFixed(1)} / 70`],
    ['Goal completion', `${Number(summary.completion_points).toFixed(1)} / 20`],
    ['Perfect day', `${summary.perfect_day_bonus} / 10`],
    ['Reward XP', `+${summary.reward_points} / 5`],
  ];
  return (
    <Card>
      <T variant="h2">Your score, explained</T>
      <T color={colors.textMuted}>
        {summary.is_closed ? 'Final score' : 'Today so far'} ·{' '}
        {summary.performance_level.replaceAll('_', ' ')}
      </T>
      {rows.map(([label, value]) => (
        <View key={label} style={layout.between}>
          <T color={colors.textMuted}>{label}</T>
          <T variant="label">{value}</T>
        </View>
      ))}
      <View style={layout.between}>
        <T variant="label">Base score</T>
        <T variant="label">{summary.base_score} / 100</T>
      </View>
      <View style={layout.between}>
        <T variant="label">Final score</T>
        <T variant="h2" color={colors.success}>
          {summary.points} / 105
        </T>
      </View>
      <T variant="caption" color={colors.textMuted}>
        {summary.goals_met} complete · {summary.goals_total - summary.goals_met} incomplete
      </T>
    </Card>
  );
}
