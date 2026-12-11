import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Icon } from '../src/components/Icon';
import { CharacterChoiceCard } from '../src/components/CharacterChoiceCard';
import { avatarChoices } from '../src/avatars/catalog';
import { completeOnboarding } from '../src/api/profiles';
import { profileSchema } from '../src/lib/validation';
import { requestNotifications, loadReminders, scheduleReminders } from '../src/lib/notifications';
import { queryClient, keys } from '../src/lib/query';
import { useUserId } from '../src/hooks/useSession';
import { useAction } from '../src/hooks/useAction';
import { Button } from '../src/components/Button';
import { Card, Field, Heading, Screen, T, layout } from '../src/components/ui';
import { colors } from '../src/theme/tokens';
import { supabase } from '../src/lib/supabase';
export default function Onboarding() {
  const [step, setStep] = useState(0),
    [username, setUsername] = useState(''),
    [name, setName] = useState(''),
    [avatar, setAvatar] = useState<string | null>(null);
  const [targets, setTargets] = useState(['240', '45', '3', '60']),
    [permission, setPermission] = useState<boolean | null>(null);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    id = useUserId(),
    action = useAction();
  const next = () =>
    action.run(async () => {
      if (step === 0) profileSchema.parse({ username, display_name: name });
      if (
        step === 2 &&
        targets.some(
          (t) =>
            t.trim() === '' || !Number.isFinite(Number(t)) || Number(t) < 0 || Number(t) > 100000,
        )
      )
        throw new Error('Enter a valid non-negative target for every goal.');
      if (step < 3) {
        setStep(step + 1);
        return;
      }
      try {
        await completeOnboarding({
          username,
          display_name: name,
          avatar: avatar ?? undefined,
          timezone,
          targets: targets.map(Number),
        });
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
          setStep(0);
          throw new Error('That username is taken. Try another one.');
        }
        throw error;
      }
      await queryClient.invalidateQueries({ queryKey: keys.profile(id) });
      router.replace('/');
    });
  return (
    <Screen>
      <Heading title="Make it your day." subtitle={`Step ${step + 1} of 4`} />
      <View style={layout.row}>
        {[0, 1, 2, 3].map((n) => (
          <View
            key={n}
            style={{
              height: 4,
              borderRadius: 3,
              flex: 1,
              backgroundColor: n <= step ? colors.success : colors.border,
            }}
          />
        ))}
      </View>
      {step === 0 ? (
        <>
          <Card>
            <T variant="h2">First, your player profile</T>
            <Field
              label="Username"
              value={username}
              onChangeText={(text) => setUsername(text.toLowerCase().replace(/\s/g, ''))}
              autoCapitalize="none"
              maxLength={20}
              placeholder="your_handle"
            />
            <Field
              label="Display name"
              value={name}
              onChangeText={setName}
              maxLength={40}
              placeholder="What should we call you?"
            />
          </Card>
          {avatarChoices.map((choice) => (
            <CharacterChoiceCard
              key={choice}
              avatar={choice}
              selected={avatar === choice}
              onSelect={setAvatar}
            />
          ))}
          {avatar ? (
            <Button label="Choose later" variant="ghost" onPress={() => setAvatar(null)} />
          ) : null}
        </>
      ) : null}
      {step === 1 ? (
        <Card>
          <Icon name="history" color={colors.primaryLight} size={40} />
          <T variant="h2">A fresh start at midnight.</T>
          <T color={colors.textMuted}>
            Your day closes at midnight in your timezone. We detected this from your device.
          </T>
          <T variant="h2" color={colors.success}>
            {timezone}
          </T>
          <T variant="caption" color={colors.textMuted}>
            Keep your device timezone aligned with this setting for accurate day boundaries.
          </T>
        </Card>
      ) : null}
      {step === 2 ? (
        <Card>
          <T variant="h2">Start with four good habits.</T>
          <T color={colors.textMuted}>
            80 goal points + 20 points for a perfect day. You can edit your goals later.
          </T>
          {[
            'Study · minutes per day',
            'Exercise · minutes per day',
            'Healthy meals · per day',
            'Gaming · maximum minutes',
          ].map((label, i) => (
            <Field
              key={label}
              label={label}
              keyboardType="numeric"
              value={targets[i] ?? ''}
              onChangeText={(text) => setTargets((old) => old.map((v, n) => (n === i ? text : v)))}
            />
          ))}
        </Card>
      ) : null}
      {step === 3 ? (
        <Card>
          <Icon name="today" color={colors.primaryLight} size={40} />
          <T variant="h2">A nudge when you need it.</T>
          <T color={colors.textMuted}>
            A morning reminder at 06:30 and an evening check-in at 21:30. Change either in Settings.
          </T>
          <Button
            label={permission === true ? 'Reminders enabled' : 'Allow reminders'}
            variant="secondary"
            disabled={permission === true}
            onPress={() => {
              void action.run(async () => {
                const granted = await requestNotifications();
                setPermission(granted);
                if (granted) await scheduleReminders(await loadReminders());
              });
            }}
          />
          {permission === false ? (
            <T variant="caption" color={colors.warning}>
              Permission wasn’t granted. You can enable reminders in Android Settings later.
            </T>
          ) : null}
          <T variant="caption" color={colors.textMuted}>
            Optional. You can start playing without notifications.
          </T>
        </Card>
      ) : null}
      {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      <Button
        label={step === 3 ? 'Let’s win the day' : 'Continue'}
        loading={action.busy}
        onPress={() => {
          void next();
        }}
      />
      {step > 0 ? (
        <Button label="Back" variant="ghost" onPress={() => setStep(step - 1)} />
      ) : (
        <Button
          label="Sign out"
          variant="ghost"
          onPress={() => {
            void supabase.auth.signOut();
          }}
        />
      )}
    </Screen>
  );
}
