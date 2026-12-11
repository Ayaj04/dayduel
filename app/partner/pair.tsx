import { useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { usePartnerState } from '../../src/hooks/usePartnerState';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { createInvite, redeemInvite, endPartnership } from '../../src/api/partnership';
import { queryClient, keys } from '../../src/lib/query';
import { Screen, Heading, T, Card, Field, Loading, ErrorState } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Icon } from '../../src/components/Icon';
import { Sheet } from '../../src/components/Sheet';
import { colors } from '../../src/theme/tokens';
import { useLockStore } from '../../src/store/lockStore';
export default function Pair() {
  const state = usePartnerState(),
    id = useUserId(),
    action = useAction(),
    [code, setCode] = useState(''),
    [ending, setEnding] = useState(false);
  const pair = state.pairing.data;
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: keys.partnership(id) });
    await queryClient.invalidateQueries({ queryKey: ['partner-profile'] });
    queryClient.removeQueries({ queryKey: ['partner'] });
  };
  return (
    <Screen>
      <Heading
        title="Find your other player"
        subtitle="One invite. A whole lot of motivation."
        back
      />
      {state.pairing.isPending ? (
        <Loading />
      ) : state.pairing.error ? (
        <ErrorState retry={state.retry} />
      ) : pair?.status === 'active' ? (
        <Card>
          <Icon name="duel" color={colors.primaryLight} size={40} />
          <T variant="h2">You’re paired up.</T>
          <T color={colors.textMuted}>
            Your partner: {state.profile?.display_name ?? 'Connected'}. Progress updates for both of
            you automatically.
          </T>
          <Button label="End partnership" variant="danger" onPress={() => setEnding(true)} />
        </Card>
      ) : (
        <>
          <Card>
            <T variant="h2">Invite your partner</T>
            <T color={colors.textMuted}>
              Send them your six-character code. They’ll enter it on their own account.
            </T>
            {pair?.invite_code ? (
              <>
                <T
                  variant="display"
                  style={{ textAlign: 'center', letterSpacing: 6 }}
                  color={colors.success}
                >
                  {pair.invite_code}
                </T>
                <Button
                  label="Copy invite code"
                  icon="copy"
                  variant="secondary"
                  onPress={() => {
                    void action.run(
                      () => Clipboard.setStringAsync(pair.invite_code),
                      'Invite code copied.',
                    );
                  }}
                />
                <Button
                  label="Create a new code"
                  variant="ghost"
                  loading={action.busy}
                  onPress={() => {
                    void action.run(async () => {
                      await createInvite();
                      await refresh();
                    });
                  }}
                />
              </>
            ) : (
              <Button
                label="Create invite"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    await createInvite();
                    await refresh();
                  });
                }}
              />
            )}
          </Card>
          <Card>
            <T variant="h2">Already have a code?</T>
            <Field
              label="Partner’s invite code"
              value={code}
              onChangeText={(text) => setCode(text.toUpperCase().replace(/\s/g, ''))}
              autoCapitalize="characters"
              maxLength={6}
              placeholder="ABC123"
            />
            <Button
              label="Join your partner"
              disabled={code.length !== 6}
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  await redeemInvite(code);
                  await refresh();
                  setCode('');
                }, 'You’re a duo now!');
              }}
            />
          </Card>
        </>
      )}
      {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      <Sheet visible={ending} title="End this partnership?" onClose={() => setEnding(false)}>
        <T color={colors.textMuted}>
          Both players keep their own history. Shared progress will no longer be visible.
        </T>
        <Button
          label="End partnership"
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              await endPartnership();
              useLockStore.getState().lock();
              await refresh();
              setEnding(false);
            }, 'Partnership ended.');
          }}
        />
      </Sheet>
    </Screen>
  );
}
