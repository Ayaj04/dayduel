import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { useProfile } from '../../src/hooks/useProfile';
import {
  useActivities,
  useAddLog,
  usePendingPenaltyCount,
  useHolidays,
  useSummaries,
  refreshScores,
} from '../../src/hooks/useData';
import { getLogs, deleteLog } from '../../src/api/logs';
import { useAction } from '../../src/hooks/useAction';
import { syncDays } from '../../src/hooks/useDayCloser';
import { useUserId } from '../../src/hooks/useSession';
import { today } from '../../src/lib/dates';
import { streak } from '../../src/lib/scoring';
import { logValueSchema, messageOf } from '../../src/lib/validation';
import { colors } from '../../src/theme/tokens';
import { T, Screen, Card, Field, Loading, ErrorState, layout } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { GoalCard } from '../../src/components/GoalCard';
import { CharacterCompanion } from '../../src/components/CharacterCompanion';
import { SOUTH_ASIAN_AVATAR, hasCharacterAvatar, poseForToday } from '../../src/avatars/catalog';
import { StatChip } from '../../src/components/StatChip';
import { PartnerWidget } from '../../src/components/PartnerWidget';
import { Sheet } from '../../src/components/Sheet';
import { Celebrate } from '../../src/components/Celebrate';
import { toast } from '../../src/components/Toast';
import { useDayDuel2 } from '../../src/hooks/useDayDuel2';
import { claimReward, confirmZero } from '../../src/api/dayduel2';
import { keys, queryClient } from '../../src/lib/query';
import { ScoreBreakdown } from '../../src/components/ScoreBreakdown';
import { useTimerStore } from '../../src/store/timerStore';
import type { Activity } from '../../src/types/db';
export default function Today() {
  const focused = useIsFocused();
  const profile = useProfile(),
    holidays = useHolidays(focused),
    activities = useActivities(focused),
    summaries = useSummaries(focused),
    penalties = usePendingPenaltyCount(focused),
    add = useAddLog(),
    v2 = useDayDuel2({ active: focused, windows: false, proposals: false }),
    id = useUserId();
  const summary = summaries.data?.find((s) => s.summary_date === today());
  const action = useAction(),
    [custom, setCustom] = useState<Activity | null>(null),
    [value, setValue] = useState(''),
    [mealName, setMealName] = useState(''),
    [partnerDescription, setPartnerDescription] = useState(''),
    [showLogPicker, setShowLogPicker] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [celebrate, setCelebrate] = useState(false);
  const [showReward, setShowReward] = useState(false);
  const celebrated = useRef<string | null>(null),
    timer = useTimerStore();
  useEffect(() => {
    if (
      summary &&
      summary.goals_total > 0 &&
      summary.goals_total === summary.goals_met &&
      celebrated.current !== today()
    ) {
      celebrated.current = today();
      setCelebrate(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast('Every goal complete. Keep it up!');
    }
  }, [summary]);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await syncDays(id, true);
    } catch (e) {
      toast(messageOf(e), 'error');
    } finally {
      setRefreshing(false);
    }
  };
  const log = (activity: Activity, amount: number) =>
    action.run(async () => {
      if (activity.unit === 'boolean' && amount === 0) {
        const entries = await getLogs(id, today());
        for (const entry of entries.filter((l) => l.activity_id === activity.id))
          await deleteLog(entry.id, id);
        await refreshScores(id);
      } else {
        await add.mutateAsync({ activityId: activity.id, value: amount });
      }
    }, 'Logged. Keep it going!');
  const active = activities.data?.filter((a) => a.is_active) ?? [],
    holidayToday = holidays.data?.some((h) => h.holiday_date === today()) ?? false,
    pending = penalties.data ?? 0,
    currentStreak = streak(summaries.data ?? [], today()),
    reward = v2.rewards.data?.find((r) => r.status === 'eligible'),
    allGoalsMet = !!summary && summary.goals_total > 0 && summary.goals_met === summary.goals_total,
    avatar = hasCharacterAvatar(profile.data?.avatar_emoji) ? profile.data.avatar_emoji : null,
    characterSelected = avatar !== null;
  const hour = new Date().getHours(),
    greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <>
      <Screen
        refresh={() => {
          void refresh();
        }}
        refreshing={refreshing}
      >
        <View style={styles.header}>
          <T variant="caption" color={colors.success} style={styles.kicker}>
            DAYDUEL / TODAY
          </T>
          <T variant="h1" style={styles.greeting}>
            {greeting}, {profile.data?.display_name ?? 'player'}
          </T>
          <View style={layout.between}>
            <T color={colors.textMuted} style={{ flex: 1 }}>
              {format(new Date(), 'EEEE, d MMMM')}
            </T>
            <StatChip label={`🔥 ${currentStreak} day streak`} color={colors.warning} />
          </View>
        </View>
        {activities.isPending || summaries.isPending || holidays.isPending ? (
          <Loading />
        ) : activities.error || summaries.error || holidays.error ? (
          <ErrorState
            retry={() => {
              void refresh();
            }}
          />
        ) : (
          <>
            <CharacterCompanion
              avatar={avatar ?? SOUTH_ASIAN_AVATAR}
              pose={poseForToday({
                holiday: holidayToday,
                pendingDares: pending,
                allGoalsMet,
                streak: currentStreak,
                hour,
              })}
              message={
                !characterSelected
                  ? 'Pick your character and make this story yours.'
                  : holidayToday
                    ? 'Rest today. Your streak is safe.'
                    : allGoalsMet
                      ? 'You cleared every goal. Nice work!'
                      : pending > 0
                        ? 'A dare is waiting. You can do it.'
                        : currentStreak >= 3
                          ? 'You are building real momentum.'
                          : hour < 12
                            ? 'Fresh day, fresh chance.'
                            : hour < 18
                              ? 'One focused step at a time.'
                              : 'There is still time for a small win.'
              }
              actionLabel={
                !characterSelected
                  ? 'Choose your character'
                  : holidayToday
                    ? 'View your holidays'
                    : pending > 0 && !allGoalsMet
                      ? 'View your dares'
                      : allGoalsMet || currentStreak >= 3
                        ? 'View your progress'
                        : 'View your goals'
              }
              onPress={() =>
                router.push(
                  !characterSelected
                    ? '/profile'
                    : holidayToday
                      ? '/holidays'
                      : pending > 0 && !allGoalsMet
                        ? '/(tabs)/dares'
                        : allGoalsMet || currentStreak >= 3
                          ? '/(tabs)/history'
                          : '/goals',
                )
              }
              onLogActivity={() => setShowLogPicker(true)}
              points={summary?.scoring_version === 2 ? summary.base_score : (summary?.points ?? 0)}
              met={summary?.goals_met ?? 0}
              total={active.length}
              holiday={holidayToday}
            />
            {summary?.scoring_version === 2 ? <ScoreBreakdown summary={summary} /> : null}
            {reward ? (
              <Card style={{ borderColor: colors.success }}>
                <T variant="h2">Excellent day! Your reward is ready.</T>
                <T color={colors.textMuted}>
                  Choose +5 XP or a Dare Choice Token before{' '}
                  {new Date(reward.claim_deadline).toLocaleString()}. Unclaimed rewards become +5
                  XP.
                </T>
                <Button label="Choose your reward" onPress={() => setShowReward(true)} />
              </Card>
            ) : null}
            {holidayToday ? (
              <Card>
                <T variant="h2">Holiday today</T>
                <T color={colors.textMuted}>
                  Goals and scoring are paused. Your streak stays safe.
                </T>
              </Card>
            ) : null}
            {!holidayToday && timer.activityId && timer.userId === id ? (
              <Button
                label="Your timer is running · Open timer"
                icon="play"
                variant="secondary"
                onPress={() => router.push('/timer')}
              />
            ) : null}
            {!holidayToday ? (
              <View style={styles.goalsPanel}>
                <View style={layout.between}>
                  <View style={{ flex: 1 }}>
                    <T variant="caption" color={colors.inkMuted} style={styles.sectionKicker}>
                      THE NEXT SMALL WIN
                    </T>
                    <T variant="h1" color={colors.ink}>
                      Today's goals
                    </T>
                  </View>
                  <Button label="Edit" variant="secondary" onPress={() => router.push('/goals')} />
                </View>
                {active.length ? (
                  active.map((activity) => (
                    <GoalCard
                      key={activity.id}
                      activity={activity}
                      progress={summary?.breakdown.find((b) => b.activity_id === activity.id)}
                      busy={action.busy || add.isPending}
                      characterSelected={characterSelected}
                      avatar={avatar}
                      add={(amount) => {
                        void log(activity, amount);
                      }}
                      custom={() => {
                        setValue(
                          activity.category === 'food' && activity.unit === 'count' ? '1' : '',
                        );
                        setMealName('');
                        setCustom(activity);
                      }}
                    />
                  ))
                ) : (
                  <View style={{ gap: 12, paddingVertical: 12 }}>
                    <T variant="h2" color={colors.ink}>
                      A fresh page. Your move.
                    </T>
                    <T color={colors.inkMuted}>Add your first goal and start building a routine.</T>
                    <Button label="Add a goal" onPress={() => router.push('/goals/edit')} />
                  </View>
                )}
              </View>
            ) : null}
            {profile.data?.partner_space_enabled ? <PartnerWidget active={focused} /> : null}
            {pending > 0 ? (
              <Card style={{ borderColor: colors.primary, backgroundColor: colors.surfaceHigh }}>
                <View style={layout.between}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T variant="caption" color={colors.primaryLight}>
                      ⚡ YOUR NEXT CHALLENGE
                    </T>
                    <T variant="h2">
                      {pending} dare{pending > 1 ? 's' : ''} waiting
                    </T>
                  </View>
                  <Button
                    label="View"
                    variant="secondary"
                    onPress={() => router.push('/(tabs)/dares')}
                  />
                </View>
              </Card>
            ) : null}
          </>
        )}
      </Screen>
      <Sheet visible={showReward} title="Excellent Day!" onClose={() => setShowReward(false)}>
        <T>You completed every goal. Choose your reward.</T>
        <T color={colors.textMuted}>
          Available tokens: {v2.availableTokens.length} / {v2.rules.data?.token_cap ?? 3}
        </T>
        <Button
          label="Claim +5 XP"
          loading={action.busy}
          onPress={() => {
            if (!reward) return;
            void action.run(async () => {
              await claimReward(reward.summary_date, 'xp');
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: keys.rewards(id) }),
                queryClient.invalidateQueries({ queryKey: keys.summaries(id) }),
              ]);
              setShowReward(false);
              setCelebrate(true);
            }, 'Five bonus points added!');
          }}
        />
        <Button
          label="Claim 1 Dare Choice Token"
          variant="secondary"
          loading={action.busy}
          disabled={v2.availableTokens.length >= (v2.rules.data?.token_cap ?? 3)}
          onPress={() => {
            if (!reward) return;
            void action.run(async () => {
              await claimReward(reward.summary_date, 'token');
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: keys.rewards(id) }),
                queryClient.invalidateQueries({ queryKey: keys.tokens(id) }),
              ]);
              setShowReward(false);
              setCelebrate(true);
            }, 'Choice Token earned!');
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
      <Sheet
        visible={showLogPicker || !!custom}
        title={custom ? `Log ${custom.name.toLowerCase()}` : 'What did you do?'}
        onClose={() => {
          setShowLogPicker(false);
          setCustom(null);
        }}
      >
        {custom ? (
          <>
            {custom.direction === 'at_most' && summary?.scoring_version === 2 ? (
              <Button
                label="Confirm zero activity today"
                variant="secondary"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    await confirmZero(custom.id);
                    await queryClient.invalidateQueries({ queryKey: keys.summaries(id) });
                    setCustom(null);
                  }, 'Zero activity confirmed.');
                }}
              />
            ) : null}
            <Field
              label={custom.unit === 'minutes' ? 'Minutes to add' : 'Count to add'}
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder="0"
              autoFocus
            />
            {custom.category === 'food' && custom.unit === 'count' ? (
              <Field
                label="Meal name (optional)"
                value={mealName}
                onChangeText={setMealName}
                maxLength={100}
                placeholder="e.g. Vegetable rice bowl"
              />
            ) : null}
            {profile.data?.share_activity_details ? (
              <Field
                label="Description for partner (optional)"
                value={partnerDescription}
                onChangeText={setPartnerDescription}
                maxLength={500}
                placeholder="Only this text will be shared"
                multiline
              />
            ) : null}
            <T variant="caption" color={colors.textMuted}>
              This adds to today’s total. Edit or delete entries from the goal’s detail view.
            </T>
            <Button
              label="Save entry"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  const amount = logValueSchema.parse(value);
                  await add.mutateAsync({
                    activityId: custom.id,
                    value: amount,
                    note: custom.category === 'food' ? mealName.trim() : undefined,
                    partnerDescription: profile.data?.share_activity_details
                      ? partnerDescription
                      : undefined,
                  });
                  setCustom(null);
                  setPartnerDescription('');
                }, 'Progress logged!');
              }}
            />
          </>
        ) : (
          <>
            {active.map((activity) => (
              <Button
                key={activity.id}
                label={activity.name}
                variant="secondary"
                onPress={() => {
                  setShowLogPicker(false);
                  if (activity.unit === 'boolean') {
                    void log(
                      activity,
                      (summary?.breakdown.find((item) => item.activity_id === activity.id)?.value ??
                        0) > 0
                        ? 0
                        : 1,
                    );
                  } else {
                    setValue(activity.category === 'food' && activity.unit === 'count' ? '1' : '');
                    setMealName('');
                    setPartnerDescription('');
                    setCustom(activity);
                  }
                }}
              />
            ))}
            {!active.length ? (
              <Button
                label="Add your first goal"
                onPress={() => {
                  setShowLogPicker(false);
                  router.push('/goals/edit');
                }}
              />
            ) : null}
          </>
        )}
      </Sheet>
      {celebrate ? <Celebrate onDone={() => setCelebrate(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, paddingTop: 4 },
  kicker: { fontSize: 11, letterSpacing: 2, fontWeight: '700' },
  greeting: { color: colors.text, fontSize: 36, lineHeight: 43 },
  goalsPanel: { backgroundColor: colors.paper, borderRadius: 28, padding: 16, gap: 12 },
  sectionKicker: { fontSize: 10, letterSpacing: 1.5, fontWeight: '700', marginBottom: 2 },
});
