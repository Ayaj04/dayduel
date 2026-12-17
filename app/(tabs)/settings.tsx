import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { useProfile } from '../../src/hooks/useProfile';
import { useSession, useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { updateProfile } from '../../src/api/profiles';
import { closeDay } from '../../src/api/summaries';
import { today, shiftDate } from '../../src/lib/dates';
import { keys, queryClient, invalidateOwn } from '../../src/lib/query';
import { supabase } from '../../src/lib/supabase';
import { partnerSpacePinQuestion } from '../../src/api/partnerSpace';
import { changePartnerSpace } from '../../src/lib/partnerSpace';
import { ProfilePortrait } from '../../src/components/ProfilePortrait';
import { cancelReminders } from '../../src/lib/notifications';
import {
  Screen,
  Heading,
  T,
  Card,
  Field,
  Loading,
  ErrorState,
  layout,
} from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Sheet } from '../../src/components/Sheet';
import { ReminderSettings } from '../../src/components/ReminderSettings';
import { colors } from '../../src/theme/tokens';
export default function Settings() {
  const profile = useProfile(),
    id = useUserId(),
    { session } = useSession(),
    action = useAction(),
    focused = useIsFocused();
  const [signingOut, setSigningOut] = useState(false),
    [unlockingSpace, setUnlockingSpace] = useState(false),
    [spacePin, setSpacePin] = useState(''),
    [spaceQuestion, setSpaceQuestion] = useState<string | null>(null),
    [spacePinLoading, setSpacePinLoading] = useState(true),
    [spacePinError, setSpacePinError] = useState<string | null>(null);
  useEffect(() => {
    if (!focused) return;
    let active = true;
    setSpacePinLoading(true);
    setSpacePinError(null);
    void partnerSpacePinQuestion()
      .then((question) => {
        if (active) setSpaceQuestion(question);
      })
      .catch((error) => {
        if (active) setSpacePinError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (active) setSpacePinLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, focused]);
  const update = async (values: Parameters<typeof updateProfile>[1]) => {
    if (values.share_activity_details === false) {
      await queryClient.cancelQueries({ queryKey: ['partner-details'] });
      queryClient.removeQueries({ queryKey: ['partner-details'] });
    }
    await updateProfile(id, values);
    await queryClient.invalidateQueries({ queryKey: keys.profile(id) });
  };
  return (
    <Screen>
      <Heading title="Your side of the duel" subtitle="Make DayDuel work for you." />
      {profile.isPending ? (
        <Loading />
      ) : profile.error || !profile.data ? (
        <ErrorState
          retry={() => {
            void profile.refetch();
          }}
        />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.paper, borderColor: colors.paperBorder }}>
            <View style={layout.row}>
              <ProfilePortrait profile={profile.data} size={72} />
              <View style={{ flex: 1, gap: 4 }}>
                <T variant="caption" color={colors.inkMuted}>
                  YOUR PROFILE
                </T>
                <T variant="h2" color={colors.ink}>
                  {profile.data.display_name}
                </T>
                <T color={colors.inkMuted}>@{profile.data.username}</T>
                <T variant="caption" color={colors.inkMuted}>
                  {session?.user.email}
                </T>
              </View>
            </View>
            <Button
              label="Edit profile"
              variant="secondary"
              onPress={() => router.push('../profile')}
            />
          </Card>
          <Card>
            <T variant="h2">Goals</T>
            <T color={colors.textMuted}>Set targets, balance points, and build your routine.</T>
            <Button
              label="Manage goals"
              variant="secondary"
              onPress={() => router.push('/goals')}
            />
          </Card>
          <Card>
            <T variant="h2">Holidays</T>
            <T color={colors.textMuted}>
              Plan up to three days off each month, at least one day ahead. Your streak stays safe.
            </T>
            <Button
              label="Manage holidays"
              variant="secondary"
              onPress={() => router.push('/holidays')}
            />
          </Card>
          <Card>
            <T variant="h2">Partner Space</T>
            <View style={layout.between}>
              <T variant="label" style={{ flex: 1 }}>
                Show partner features
              </T>
              <Switch
                accessibilityLabel="Show partner features"
                value={profile.data.partner_space_enabled}
                disabled={action.busy || spacePinLoading || !!spacePinError}
                trackColor={{ true: colors.primary, false: colors.border }}
                onValueChange={(partner_space_enabled) => {
                  if (!spaceQuestion) {
                    router.push({
                      pathname: '/partner-space-pin',
                      params: { after: partner_space_enabled ? 'on' : 'off' },
                    });
                  } else if (partner_space_enabled) {
                    setSpacePin('');
                    action.clearError();
                    setUnlockingSpace(true);
                  } else {
                    void action.run(() => changePartnerSpace(id, false));
                  }
                }}
              />
            </View>
            <T variant="caption" color={colors.textMuted}>
              Turning it on requires your separate 6-digit Partner Space PIN. Turning it off hides
              the Duel tab, partner widgets and pairing. Your partnership stays in place.
            </T>
            {spacePinError ? <T color={colors.danger}>{spacePinError}</T> : null}
            <Button
              label={spaceQuestion ? 'Change Partner Space PIN' : 'Set Partner Space PIN'}
              variant="secondary"
              onPress={() => router.push('/partner-space-pin')}
            />
          </Card>
          {profile.data.partner_space_enabled ? (
            <Card>
              <T variant="h2">Your partner</T>
              <T variant="caption" color={colors.textMuted}>
                Your active partner can see goal names, targets, aggregate progress, scores and
                dares. Partner Space hides these features when off.
              </T>
              <View style={layout.between}>
                <T variant="label" style={{ flex: 1 }}>
                  Share activity details
                </T>
                <Switch
                  accessibilityLabel="Share activity details with partner"
                  value={profile.data.share_activity_details ?? false}
                  disabled={action.busy}
                  trackColor={{ true: colors.primary, false: colors.border }}
                  onValueChange={(share_activity_details) => {
                    void action.run(() => update({ share_activity_details }));
                  }}
                />
              </View>
              <T variant="caption" color={colors.textMuted}>
                Off by default. When on, your partner can see entry quantities and the times they
                were logged, including past entries. Private notes and meal names stay private. Only
                descriptions you mark for your partner are shared.
              </T>
              <Button
                label="Pairing & invitations"
                icon="duel"
                variant="secondary"
                onPress={() => router.push('/partner/pair')}
              />
            </Card>
          ) : null}
          <Card>
            <View style={layout.between}>
              <T variant="h2">Playful dares</T>
              <Switch
                accessibilityLabel="Enable dares"
                value={profile.data.penalty_enabled}
                disabled={action.busy}
                trackColor={{ true: colors.primary, false: colors.border }}
                onValueChange={(penalty_enabled) => {
                  void action.run(() => update({ penalty_enabled }));
                }}
              />
            </View>
            <T variant="caption" color={colors.textMuted}>
              After an incomplete day, your partner has 24 hours to assign one shared dare. If they
              do not, the system assigns one automatically. No points are deducted. Turning this off
              leaves existing dares in place.
            </T>
          </Card>
          <ReminderSettings />
          <Card>
            <T variant="h2">Account</T>
            <T color={colors.textMuted}>{session?.user.email}</T>
            <Button
              label="Change password by email"
              variant="secondary"
              onPress={() => router.push('/password')}
            />
            <Button label="Sign out" variant="danger" onPress={() => setSigningOut(true)} />
          </Card>
          {__DEV__ ? (
            <Card>
              <T variant="h2">Development</T>
              <Button
                label="Close yesterday now"
                variant="secondary"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    await closeDay(shiftDate(today(), -1));
                    await invalidateOwn(id);
                  }, 'Yesterday closed. Check Dares.');
                }}
              />
            </Card>
          ) : null}
        </>
      )}
      <Sheet visible={signingOut} title="Sign out of DayDuel?" onClose={() => setSigningOut(false)}>
        <T color={colors.textMuted}>
          Your synced progress stays safe. Any running timer will be discarded on this device.
        </T>
        <Button
          label="Sign out"
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              await cancelReminders();
              const { error } = await supabase.auth.signOut();
              if (error) throw error;
              setSigningOut(false);
            });
          }}
        />
      </Sheet>
      <Sheet
        visible={unlockingSpace}
        title="Turn on Partner Space"
        onClose={() => setUnlockingSpace(false)}
      >
        <T color={colors.textMuted}>Enter your separate 6-digit Partner Space PIN.</T>
        <Field
          label="Partner Space PIN"
          value={spacePin}
          onChangeText={(value) => setSpacePin(value.replace(/\D/g, '').slice(0, 6))}
          secureTextEntry
          keyboardType="number-pad"
          maxLength={6}
        />
        <Button
          label="Unlock Partner Space"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (!/^\d{6}$/.test(spacePin)) throw new Error('Enter your 6-digit PIN.');
              await changePartnerSpace(id, true, spacePin);
              setUnlockingSpace(false);
              setSpacePin('');
            });
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
    </Screen>
  );
}
