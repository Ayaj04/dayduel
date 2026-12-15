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
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const { ready, error: linkError, userId } = useAuthLink('reset-password');
  const { session } = useSession();
  const action = useAction();
  const recoveryReady = ready && !!userId && session?.user.id === userId;

  const finishSignOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      setSignOutError('Your password was saved, but this device could not sign out. Try again.');
      return;
    }
    setSignOutError(null);
  };

  return (
    <Screen>
      <Heading title="Choose a new password" back={!updated} />
      <Card>
        {updated ? (
          <>
            <T variant="h2" color={colors.success}>Password updated</T>
            <T color={colors.textMuted}>Sign in with your new password to continue.</T>
            {signOutError ? <T color={colors.danger}>{signOutError}</T> : null}
            <Button
              label={signOutError ? 'Try signing out again' : 'Go to sign in'}
              loading={action.busy}
              onPress={() => {
                if (!signOutError) {
                  router.replace('/(auth)/sign-in');
                  return;
                }
                void action.run(finishSignOut);
              }}
            />
          </>
        ) : recoveryReady ? (
          <>
            <T color={colors.textMuted}>Your reset link is verified. Choose a password with at least 8 characters.</T>
            <Field
              label="New password"
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect={false}
              value={password}
              onChangeText={setPassword}
            />
            <Field
              label="Confirm new password"
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect={false}
              value={confirm}
              onChangeText={setConfirm}
            />
            <Button
              label={showPassword ? 'Hide passwords' : 'Show passwords'}
              variant="ghost"
              onPress={() => setShowPassword((current) => !current)}
            />
            <Button
              label="Save new password"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  if (password.length < 8) throw new Error('Use at least 8 characters.');
                  if (password !== confirm) throw new Error('Passwords do not match.');
                  if (!recoveryReady) throw new Error('Your reset session ended. Request a new link.');
                  const { data: verified, error: verificationError } = await supabase.auth.getUser();
                  if (verificationError || verified.user?.id !== userId)
                    throw new Error('Your reset session ended. Request a new link.');
                  const { error } = await supabase.auth.updateUser({ password });
                  if (error) throw error;
                  setPassword('');
                  setConfirm('');
                  setUpdated(true);
                  await finishSignOut();
                });
              }}
            />
          </>
        ) : (
          <T color={linkError || ready ? colors.danger : colors.textMuted}>
            {linkError ?? (ready ? 'Your reset session ended. Request a new link.' : 'Checking your reset link...')}
          </T>
        )}
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
        {!updated && (linkError || ready) ? (
          <Button
            label="Request a new reset link"
            variant="ghost"
            onPress={() => router.replace('/password')}
          />
        ) : null}
      </Card>
    </Screen>
  );
}
