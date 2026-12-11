import { backOrReplace } from '../../src/lib/navigation';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useActivities, refreshScores } from '../../src/hooks/useData';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { saveActivity, archiveActivity, getTimeGoalChangesUsed } from '../../src/api/activities';
import { GOAL_CATEGORIES } from '../../src/config';
import { activitySchema } from '../../src/lib/validation';
import type { Category, Direction, Unit } from '../../src/types/db';
import { Button } from '../../src/components/Button';
import { Sheet } from '../../src/components/Sheet';
import {
  Card,
  Field,
  Heading,
  Screen,
  T,
  Loading,
  ErrorState,
  layout,
} from '../../src/components/ui';
import { colors } from '../../src/theme/tokens';
export default function EditGoal() {
  const { id } = useLocalSearchParams<{ id?: string }>(),
    userId = useUserId(),
    activities = useActivities(),
    action = useAction();
  const activity = activities.data?.find((a) => a.id === id);
  const timeChanges = useQuery({
    queryKey: ['time-goal-changes', id],
    queryFn: () => getTimeGoalChangesUsed(id!),
    enabled: !!id && !!activity,
  });
  const [name, setName] = useState(''),
    [category, setCategory] = useState<Category>('study'),
    [unit, setUnit] = useState<Unit>('minutes'),
    [direction, setDirection] = useState<Direction>('at_least'),
    [target, setTarget] = useState('30'),
    [weight, setWeight] = useState('0'),
    [archive, setArchive] = useState(false);
  useEffect(() => {
    if (activity) {
      setName(activity.name);
      setCategory(activity.category);
      setUnit(activity.unit);
      setDirection(activity.direction);
      setTarget(String(activity.daily_target));
      setWeight(String(activity.points_weight));
    }
  }, [activity]);
  const remaining =
    80 -
    (activities.data
      ?.filter((a) => a.is_active && a.id !== id)
      .reduce((sum, a) => sum + a.points_weight, 0) ?? 0);
  const save = () =>
    action.run(async () => {
      if (!target.trim() || !weight.trim())
        throw new Error('Fill in the target and points weight.');
      const parsed = activitySchema.parse({
        name,
        category,
        unit,
        direction,
        daily_target: target,
        points_weight: weight,
      });
      if (parsed.points_weight > remaining)
        throw new Error(
          `You have ${remaining} points available. Reduce another goal’s weight first.`,
        );
      await saveActivity(userId, { ...parsed, is_active: true }, id);
      await refreshScores(userId);
      backOrReplace('/goals');
    }, 'Goal saved.');
  return (
    <Screen>
      <Heading
        title={id ? 'Edit goal' : 'A new daily win'}
        subtitle="Changes apply to today and future days."
        back
      />
      {activities.isPending ? (
        <Loading />
      ) : activities.error ? (
        <ErrorState
          retry={() => {
            void activities.refetch();
          }}
        />
      ) : (
        <>
          <Card>
            <Field
              label="Goal name"
              value={name}
              onChangeText={setName}
              maxLength={60}
              placeholder="e.g. Read a chapter"
            />
            <T variant="label">Category</T>
            <View style={layout.wrap}>
              {(GOAL_CATEGORIES as readonly Category[]).map((c) => (
                <Button
                  key={c}
                  label={c.charAt(0).toUpperCase() + c.slice(1)}
                  variant={category === c ? 'primary' : 'secondary'}
                  onPress={() => setCategory(c)}
                />
              ))}
            </View>
            <T variant="label">Track as</T>
            <View style={layout.wrap}>
              {(['minutes', 'count', 'boolean'] as Unit[]).map((u) => (
                <Button
                  key={u}
                  label={u === 'boolean' ? 'Yes / no' : u === 'count' ? 'Count' : 'Minutes'}
                  variant={unit === u ? 'primary' : 'secondary'}
                  disabled={
                    !!activity &&
                    (timeChanges.data ?? 0) >= 2 &&
                    u !== activity.unit &&
                    (u === 'minutes' || activity.unit === 'minutes')
                  }
                  onPress={() => {
                    setUnit(u);
                    if (u === 'boolean') setTarget('1');
                  }}
                />
              ))}
            </View>
            <T variant="label">Direction</T>
            <View style={layout.wrap}>
              {(['at_least', 'at_most'] as Direction[]).map((d) => (
                <Button
                  key={d}
                  label={d === 'at_least' ? 'Reach a target' : 'Stay under a limit'}
                  variant={direction === d ? 'primary' : 'secondary'}
                  onPress={() => setDirection(d)}
                />
              ))}
            </View>
            <Field
              label={unit === 'minutes' ? 'Daily time goal (minutes)' : 'Daily target'}
              value={target}
              onChangeText={setTarget}
              keyboardType="numeric"
              editable={
                unit !== 'boolean' &&
                !(activity && (timeChanges.data ?? 0) >= 2 && activity.unit === 'minutes')
              }
            />
            {activity && (activity.unit === 'minutes' || unit === 'minutes') ? (
              <T
                variant="caption"
                color={(timeChanges.data ?? 0) >= 2 ? colors.warning : colors.textMuted}
              >
                Time goal changes this month: {timeChanges.data ?? 0} of 2. Changing the target or
                switching to/from minutes uses one change. The first target set when creating a goal
                is free.
              </T>
            ) : null}
            {timeChanges.error ? (
              <T color={colors.danger}>
                Could not load time goal changes. The server will still enforce the limit.
              </T>
            ) : null}
            <Field
              label={`Points weight · ${remaining} available`}
              value={weight}
              onChangeText={setWeight}
              keyboardType="numeric"
            />
            <T variant="caption" color={colors.textMuted}>
              Active goals share a budget of 80 points. Allocate all 80 to make 100 points possible
              with the daily bonus.
            </T>
          </Card>
          {action.error ? <T color={colors.danger}>{action.error}</T> : null}
          <Button
            label={activity && !activity.is_active ? 'Save and restore goal' : 'Save goal'}
            loading={action.busy}
            onPress={() => {
              void save();
            }}
          />
          {activity?.is_active ? (
            <Button label="Archive goal" variant="danger" onPress={() => setArchive(true)} />
          ) : null}
        </>
      )}
      <Sheet title="Archive this goal?" visible={archive} onClose={() => setArchive(false)}>
        <T color={colors.textMuted}>
          It will leave today’s active goals. Your closed-day history stays intact.
        </T>
        <Button
          label="Archive goal"
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (!id) return;
              await archiveActivity(id, userId);
              await refreshScores(userId);
              setArchive(false);
              backOrReplace('/goals');
            }, 'Goal archived.');
          }}
        />
      </Sheet>
    </Screen>
  );
}
