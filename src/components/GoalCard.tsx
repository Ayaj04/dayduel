import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import type { Activity, Breakdown } from '../types/db';
import { colors } from '../theme/tokens';
import { Button } from './Button';
import { Icon } from './Icon';
import { CharacterSticker } from './CharacterSticker';
import { poseForGoal, type AvatarId } from '../avatars/catalog';
import { T, layout } from './ui';
import { useTimerStore } from '../store/timerStore';
import { useUserId } from '../hooks/useSession';

export function GoalCard({
  activity,
  progress,
  busy,
  add,
  custom,
  characterSelected,
  avatar,
}: {
  activity: Activity;
  progress?: Breakdown;
  busy: boolean;
  add: (value: number) => void;
  custom: () => void;
  characterSelected: boolean;
  avatar?: AvatarId | null;
}) {
  const id = useUserId();
  const timer = useTimerStore();
  const [expanded, setExpanded] = useState(false);
  const value = progress?.value ?? 0;
  const color = colors[activity.category];
  const exceeded = activity.direction === 'at_most' && value > activity.daily_target;
  const ratio =
    activity.daily_target > 0
      ? Math.min(1, value / activity.daily_target)
      : value > 0 || progress?.met
        ? 1
        : 0;
  const unit = activity.unit === 'minutes' ? 'min' : activity.unit === 'count' ? 'count' : 'done';

  return (
    <Animated.View
      entering={FadeInDown.duration(250).reduceMotion(ReduceMotion.System)}
      style={styles.card}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${activity.name}, ${value} of ${activity.daily_target} ${unit}, ${expanded ? 'hide' : 'show'} quick actions`}
        accessibilityState={{ expanded }}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          setExpanded((current) => !current);
        }}
        style={layout.row}
      >
        <View style={[styles.icon, { backgroundColor: `${color}25` }]}>
          <Icon name={activity.category} color={colors.ink} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label" color={colors.ink} numberOfLines={1}>
            {activity.name}
          </T>
          <T variant="caption" color={exceeded ? colors.danger : colors.inkMuted}>
            {value} / {activity.daily_target} {unit}
            {activity.direction === 'at_most' ? ' · daily limit' : ''}
          </T>
        </View>
        <Icon
          name={progress?.met ? 'check' : 'next'}
          color={progress?.met ? colors.exercise : colors.inkMuted}
          size={20}
        />
      </Pressable>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${ratio * 100}%`, backgroundColor: exceeded ? colors.danger : color },
          ]}
        />
      </View>
      {expanded ? (
        <View style={styles.actions}>
          {characterSelected ? (
            <View style={styles.stickerRow}>
              <CharacterSticker
                pose={poseForGoal(activity.category, !!progress?.met, activity.name)}
                size={82}
                avatar={avatar}
              />
              <T variant="caption" color={colors.inkMuted} style={{ flex: 1 }}>
                {progress?.met
                  ? '✨ Goal complete. Keep that momentum.'
                  : 'A small step still counts.'}
              </T>
            </View>
          ) : null}
          <View style={layout.wrap}>
            {activity.category === 'food' && activity.unit === 'count' ? (
              <Button
                label="Add named meal"
                variant="secondary"
                style={{ flexGrow: 1 }}
                disabled={busy}
                onPress={custom}
              />
            ) : null}
            {(activity.unit === 'minutes' ? [15, 30, 60] : [1]).map((amount) => (
              <Button
                key={amount}
                label={
                  activity.unit === 'boolean'
                    ? value > 0
                      ? 'Undo'
                      : 'Mark done'
                    : activity.category === 'food' && activity.unit === 'count'
                      ? 'Quick +1'
                      : `+${amount}`
                }
                accessibilityLabel={
                  activity.unit === 'boolean' && value > 0
                    ? `${activity.name}: undo completion`
                    : `${activity.name}: add ${amount} ${unit}`
                }
                variant="secondary"
                style={{ flexGrow: 1 }}
                disabled={busy}
                onPress={() => add(activity.unit === 'boolean' && value > 0 ? 0 : amount)}
              />
            ))}
            {activity.unit !== 'boolean' &&
            !(activity.category === 'food' && activity.unit === 'count') ? (
              <Button
                label="Custom"
                accessibilityLabel={`${activity.name}: custom entry`}
                variant="secondary"
                disabled={busy}
                onPress={custom}
              />
            ) : null}
          </View>
          {activity.unit === 'minutes' ? (
            <Button
              label={timer.activityId === activity.id ? 'Timer running' : 'Start timer'}
              icon="play"
              variant="secondary"
              onPress={() => {
                timer.start(activity.id, id);
                router.push('/timer');
              }}
            />
          ) : null}
          <Button
            label="View entries"
            icon="next"
            variant="ghost"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => router.push({ pathname: '/activity/[id]', params: { id: activity.id } })}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paperRaised,
    borderWidth: 1,
    borderColor: colors.paperBorder,
    borderRadius: 22,
    padding: 14,
    gap: 11,
  },
  icon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  track: { height: 7, borderRadius: 9, backgroundColor: colors.paperBorder, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 9 },
  actions: { gap: 8, paddingTop: 6 },
  stickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
