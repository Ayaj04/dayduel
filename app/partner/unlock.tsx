import { backOrReplace } from '../../src/lib/navigation';
import { useState } from 'react';
import { router } from 'expo-router';
import { useLockStore } from '../../src/store/lockStore';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { verifyPin, authenticateBiometric, pinSupported } from '../../src/lib/pin';
import { Screen, Heading, Card, Field, T } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Icon } from '../../src/components/Icon';
import { colors } from '../../src/theme/tokens';
export default function Unlock() {
  const [pin, setPin] = useState(''),
    id = useUserId(),
    lock = useLockStore(),
    action = useAction();
  const done = () => {
    lock.unlock();
    backOrReplace('/(tabs)/duel');
  };
  return (
    <Screen>
      <Heading
        title="Just between you two."
        subtitle="Unlock your partner’s shared progress."
        back
      />
      <Card>
        <Icon name="lock" color={colors.primaryLight} size={40} />
        {!pinSupported ? (
          <T color={colors.textMuted}>
            Partner PIN uses Android secure storage. Open the Android app to unlock.
          </T>
        ) : (
          <>
            <Field
              label="Partner View PIN"
              value={pin}
              onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
              secureTextEntry
              keyboardType="number-pad"
              maxLength={4}
              autoFocus
            />
            <Button
              label="Unlock partner view"
              disabled={pin.length !== 4}
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  if (!(await verifyPin(id, pin))) {
                    setPin('');
                    throw new Error('That PIN didn’t match. Try again.');
                  }
                  done();
                });
              }}
            />
            {lock.biometric ? (
              <Button
                label="Use fingerprint"
                variant="secondary"
                onPress={() => {
                  void action.run(async () => {
                    if (await authenticateBiometric()) done();
                  });
                }}
              />
            ) : null}
            {action.error ? <T color={colors.danger}>{action.error}</T> : null}
            <Button
              label="Forgot PIN? Answer recovery question"
              variant="ghost"
              onPress={() => router.replace('/partner/pin-setup')}
            />
          </>
        )}
      </Card>
    </Screen>
  );
}
