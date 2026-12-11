import { backOrReplace } from '../../src/lib/navigation';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { useLockStore } from '../../src/store/lockStore';
import {
  biometricAvailable,
  pinSupported,
  pinSettings,
  savePin,
  verifyPin,
  removePin,
  recoveryQuestions,
  recoveryQuestion,
  saveRecoveryQuestion,
  verifyRecoveryAnswer,
} from '../../src/lib/pin';
import { Screen, Heading, Card, Field, T, layout } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { colors } from '../../src/theme/tokens';
export default function PinSetup() {
  const [question, setQuestion] = useState<string>(recoveryQuestions[0]);
  const [storedQuestion, setStoredQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState(''),
    [current, setCurrent] = useState('');
  const [pin, setPin] = useState(''),
    [confirm, setConfirm] = useState('');
  const [bio, setBio] = useState(false),
    [available, setAvailable] = useState(false);
  const id = useUserId(),
    lock = useLockStore(),
    action = useAction();
  useEffect(() => {
    void biometricAvailable()
      .then(setAvailable)
      .catch(() => setAvailable(false));
    void recoveryQuestion(id)
      .then(setStoredQuestion)
      .catch(() => setStoredQuestion(null));
  }, [id]);
  const verifyExisting = async () => {
    if (!(await pinSettings(id)).configured) return;
    const saved = await recoveryQuestion(id);
    if (saved) {
      if (!(await verifyRecoveryAnswer(id, answer)))
        throw new Error('Recovery answer did not match.');
    } else if (!(await verifyPin(id, current))) throw new Error('Current PIN is incorrect.');
  };
  return (
    <Screen>
      <Heading
        title={lock.configured ? 'Partner view lock' : 'Set your Partner View PIN'}
        subtitle="Protect shared progress on this device."
        back
      />
      <Card>
        <T color={colors.textMuted}>
          Your PIN and recovery answer stay in secure storage on this device.
        </T>
        {!pinSupported ? (
          <T color={colors.warning}>PIN setup is available in the Android app.</T>
        ) : (
          <>
            {lock.configured && storedQuestion ? (
              <>
                <T variant="label">Recovery question: {storedQuestion}</T>
                <Field
                  label="Your recovery answer"
                  value={answer}
                  onChangeText={setAnswer}
                  secureTextEntry
                />
              </>
            ) : null}
            {lock.configured && !storedQuestion ? (
              <>
                <T color={colors.warning}>
                  Your older PIN has no recovery question yet. Enter it once to set one before
                  future changes.
                </T>
                <Field
                  label="Current PIN"
                  value={current}
                  onChangeText={(v) => setCurrent(v.replace(/\D/g, '').slice(0, 4))}
                  secureTextEntry
                  keyboardType="number-pad"
                  maxLength={4}
                />
              </>
            ) : null}
            {!storedQuestion ? (
              <>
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
                <Field
                  label="Recovery answer"
                  value={answer}
                  onChangeText={setAnswer}
                  secureTextEntry
                />
              </>
            ) : null}
            {lock.configured && !storedQuestion ? (
              <Button
                label="Save recovery question"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    if (!(await verifyPin(id, current)))
                      throw new Error('Current PIN is incorrect.');
                    await saveRecoveryQuestion(id, question, answer);
                    setStoredQuestion(question);
                    setAnswer('');
                  }, 'Recovery question saved. You can now change your PIN.');
                }}
              />
            ) : (
              <>
                <Field
                  label="New 4-digit PIN"
                  value={pin}
                  onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
                  secureTextEntry
                  keyboardType="number-pad"
                  maxLength={4}
                />
                <Field
                  label="Confirm new PIN"
                  value={confirm}
                  onChangeText={(v) => setConfirm(v.replace(/\D/g, '').slice(0, 4))}
                  secureTextEntry
                  keyboardType="number-pad"
                  maxLength={4}
                />
                {available ? (
                  <View style={layout.between}>
                    <T>Use fingerprint</T>
                    <Switch
                      accessibilityLabel="Use fingerprint"
                      value={bio}
                      onValueChange={setBio}
                      trackColor={{ true: colors.primary, false: colors.border }}
                    />
                  </View>
                ) : null}
                <Button
                  label="Save PIN"
                  loading={action.busy}
                  onPress={() => {
                    void action.run(async () => {
                      if (pin !== confirm) throw new Error('The new PINs do not match.');
                      if (!/^\d{4}$/.test(pin)) throw new Error('Choose exactly 4 digits.');
                      await verifyExisting();
                      if (!storedQuestion) await saveRecoveryQuestion(id, question, answer);
                      await savePin(id, pin, bio);
                      lock.setConfigured(true, bio);
                      backOrReplace('/(tabs)/settings');
                    }, 'PIN saved. Partner view is locked.');
                  }}
                />
                {lock.configured ? (
                  <Button
                    label="Disable PIN"
                    variant="danger"
                    loading={action.busy}
                    onPress={() => {
                      void action.run(async () => {
                        await verifyExisting();
                        await removePin(id);
                        lock.setConfigured(false);
                        lock.lock();
                        backOrReplace('/(tabs)/settings');
                      }, 'PIN removed.');
                    }}
                  />
                ) : null}
              </>
            )}
            {action.error ? <T color={colors.danger}>{action.error}</T> : null}
          </>
        )}
      </Card>
    </Screen>
  );
}
