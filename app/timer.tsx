import { backOrReplace } from '../src/lib/navigation';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTimerStore } from '../src/store/timerStore';
import { useActivities, useAddLog } from '../src/hooks/useData';
import { useAction } from '../src/hooks/useAction';
import { useUserId } from '../src/hooks/useSession';
import { useProfile } from '../src/hooks/useProfile';
import { hasCharacterAvatar } from '../src/avatars/catalog';
import { CharacterSticker } from '../src/components/CharacterSticker';
import { logValueSchema } from '../src/lib/validation';
import {
  Screen,
  Heading,
  T,
  Card,
  Field,
  EmptyState,
  Loading,
  ErrorState,
} from '../src/components/ui';
import { Button } from '../src/components/Button';
import { Sheet } from '../src/components/Sheet';
import { toast } from '../src/components/Toast';
import { colors } from '../src/theme/tokens';
export default function Timer() {
  const timer = useTimerStore(),
    userId = useUserId(),
    profile = useProfile(),
    activities = useActivities(),
    add = useAddLog(),
    action = useAction();
  const [now, setNow] = useState(Date.now()),
    [minutes, setMinutes] = useState(''),
    [discard, setDiscard] = useState(false);
  const activity = activities.data?.find((a) => a.id === timer.activityId);
  const seconds = Math.max(
    0,
    Math.floor(((timer.stoppedAt ?? now) - (timer.startedAt ?? now)) / 1000),
  );
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (timer.stoppedAt && timer.startedAt)
      setMinutes(String(Math.max(1, Math.round((timer.stoppedAt - timer.startedAt) / 60000))));
  }, [timer.stoppedAt, timer.startedAt]);
  const stop = () => {
    if (seconds < 60) {
      timer.clear();
      toast('Under a minute — timer discarded.');
      backOrReplace();
    } else timer.stop();
  };
  return (
    <Screen>
      <Heading title="Focus timer" subtitle="One thing at a time. You’ve got this." back />
      {!timer.activityId || timer.userId !== userId ? (
        <EmptyState
          icon="play"
          title="Ready when you are."
          description="Start a timer from any minutes goal on Today."
          action={<Button label="Go to Today" onPress={() => router.replace('/(tabs)/today')} />}
        />
      ) : activities.isPending ? (
        <Loading />
      ) : activities.error ? (
        <ErrorState
          retry={() => {
            void activities.refetch();
          }}
        />
      ) : (
        <>
          <Card style={{ alignItems: 'center', paddingVertical: 40 }}>
            {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
              <CharacterSticker pose={timer.stoppedAt ? 'thumbsUp' : 'focusMode'} size={112} avatar={profile.data.avatar_emoji} />
            ) : null}
            <T variant="h2" color={activity ? colors[activity.category] : colors.textMuted}>
              {activity?.name ?? 'Archived goal'}
            </T>
            <T
              style={{
                fontSize: 64,
                lineHeight: 80,
                fontVariant: ['tabular-nums'],
                letterSpacing: -2,
              }}
            >
              {String(Math.floor(seconds / 60)).padStart(2, '0')}:
              {String(seconds % 60).padStart(2, '0')}
            </T>
            <T color={colors.textMuted}>
              {timer.stoppedAt
                ? 'Nice work. Save your session below.'
                : 'Keeps counting, even when the app is closed.'}
            </T>
          </Card>
          {timer.stoppedAt ? (
            <>
              <Field
                label="Minutes to log"
                keyboardType="numeric"
                value={minutes}
                onChangeText={setMinutes}
              />
              <Button
                label="Save focus session"
                disabled={!activity?.is_active}
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    const value = logValueSchema.parse(minutes);
                    await add.mutateAsync({
                      activityId: timer.activityId!,
                      value,
                      source: 'timer',
                    });
                    timer.clear();
                    backOrReplace();
                  }, 'Focus session logged!');
                }}
              />
              {!activity?.is_active ? (
                <T color={colors.warning}>
                  This goal is archived. Restore it in Goals before saving.
                </T>
              ) : null}
            </>
          ) : (
            <Button label="Stop timer" onPress={stop} />
          )}
          <Button label="Discard session" variant="ghost" onPress={() => setDiscard(true)} />
        </>
      )}
      <Sheet visible={discard} title="Discard this session?" onClose={() => setDiscard(false)}>
        <T color={colors.textMuted}>These minutes won’t be logged.</T>
        <Button
          label="Discard session"
          variant="danger"
          onPress={() => {
            timer.clear();
            setDiscard(false);
            backOrReplace();
          }}
        />
      </Sheet>
    </Screen>
  );
}
