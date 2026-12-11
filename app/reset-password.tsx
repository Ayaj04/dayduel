import { useState } from 'react';
import { router } from 'expo-router';
import { supabase } from '../src/lib/supabase';
import { useAction } from '../src/hooks/useAction';
import { useAuthLink } from '../src/hooks/useAuthLink';
import { useSession } from '../src/hooks/useSession';
import { Screen, Heading, Card, Field, T } from '../src/components/ui';
import { Button } from '../src/components/Button';
import { colors } from '../src/theme/tokens';
export default function ResetPassword() {
  const [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState('');
  const { ready, error: linkError } = useAuthLink('reset-password');
  const { session } = useSession();
  const action = useAction();
  return (
    <Screen>
      <Heading title="Choose a new password" back />
      <Card>
        {ready && session ? (
          <>
            <Field
              label="New password"
              secureTextEntry
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
            />
            <Field
              label="Confirm new password"
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
            />
            <Button
              label="Save new password"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  if (password.length < 8) throw new Error('Use at least 8 characters.');
                  if (password !== confirm) throw new Error('Passwords do not match.');
                  const { error } = await supabase.auth.updateUser({ password });
                  if (error) throw error;
                  router.replace('/');
                }, 'Password updated.');
              }}
            />
          </>
        ) : (
          <>
            <T color={linkError ? colors.danger : colors.textMuted}>
              {linkError ??
                (ready
                  ? 'Your session ended. Request a new reset link.'
                  : 'Checking your reset link…')}
            </T>
            {linkError || ready ? (
              <Button
                label="Request a new reset link"
                onPress={() => router.replace('/password')}
              />
            ) : null}
          </>
        )}
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Card>
    </Screen>
  );
}
