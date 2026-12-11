import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useUserId } from '../src/hooks/useSession';
import { useAction } from '../src/hooks/useAction';
import { recoveryQuestions } from '../src/lib/pin';
import {
  partnerSpacePinQuestion,
  setupPartnerSpacePin,
  changePartnerSpacePin,
} from '../src/api/partnerSpace';
import { changePartnerSpace } from '../src/lib/partnerSpace';
import { Screen, Heading, Card, Field, T, Loading, ErrorState, layout } from '../src/components/ui';
import { Button } from '../src/components/Button';
import { colors } from '../src/theme/tokens';

export default function PartnerSpacePin() {
  const { after } = useLocalSearchParams<{ after?: string }>();
  const id = useUserId();
  const action = useAction();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storedQuestion, setStoredQuestion] = useState<string | null>(null);
  const [question, setQuestion] = useState<string>(recoveryQuestions[0]);
  const [accountPassword, setAccountPassword] = useState('');
  const [answer, setAnswer] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  useEffect(() => {
    let active = true;
    void partnerSpacePinQuestion()
      .then((value) => {
        if (active) setStoredQuestion(value);
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <Screen>
      <Heading
        title={storedQuestion ? 'Change Partner Space PIN' : 'Set Partner Space PIN'}
        subtitle="This six-digit PIN is separate from your four-digit Partner View PIN."
        back
      />
      {loading ? (
        <Loading />
      ) : loadError ? (
        <ErrorState message={loadError} retry={() => router.replace('/partner-space-pin')} />
      ) : (
        <Card>
          {storedQuestion ? (
            <>
              <T color={colors.textMuted}>Answer your saved question to change this PIN.</T>
              <T variant="label">{storedQuestion}</T>
            </>
          ) : (
            <>
              <T color={colors.textMuted}>Confirm your account password to set up this PIN.</T>
              <Field
                label="Account password"
                value={accountPassword}
                onChangeText={setAccountPassword}
                secureTextEntry
              />
              <T variant="label">Choose a recovery question</T>
              <View style={layout.wrap}>
                {recoveryQuestions.map((item) => (
                  <Button
                    key={item}
                    label={item}
                    variant={question === item ? 'primary' : 'secondary'}
                    onPress={() => setQuestion(item)}
                  />
                ))}
              </View>
            </>
          )}
          <Field
            label={storedQuestion ? 'Recovery answer' : 'Set recovery answer'}
            value={answer}
            onChangeText={setAnswer}
            secureTextEntry
          />
          <Field
            label="New 6-digit Partner Space PIN"
            value={pin}
            onChangeText={(value) => setPin(value.replace(/\D/g, '').slice(0, 6))}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={6}
          />
          <Field
            label="Confirm new PIN"
            value={confirm}
            onChangeText={(value) => setConfirm(value.replace(/\D/g, '').slice(0, 6))}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={6}
          />
          <Button
            label={storedQuestion ? 'Change PIN' : 'Set PIN'}
            loading={action.busy}
            onPress={() => {
              void action.run(async () => {
                if (!/^\d{6}$/.test(pin)) throw new Error('Choose exactly 6 digits.');
                if (pin !== confirm) throw new Error('The PINs do not match.');
                if (storedQuestion) await changePartnerSpacePin(answer, pin);
                else await setupPartnerSpacePin({ accountPassword, pin, question, answer });
                if (after === 'off') await changePartnerSpace(id, false);
                if (after === 'on') await changePartnerSpace(id, true, pin);
                router.replace('/(tabs)/settings');
              }, 'Partner Space PIN saved.');
            }}
          />
          {action.error ? <T color={colors.danger}>{action.error}</T> : null}
        </Card>
      )}
    </Screen>
  );
}
