import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { APP_NAME } from '../config';
import { supabase } from '../lib/supabase';
import { authSchema, signInSchema } from '../lib/validation';
import { authRedirectUrl } from '../lib/authRedirect';
import { useAction } from '../hooks/useAction';
import { Button } from './Button';
import { Icon } from './Icon';
import { Card, Field, Screen, T } from './ui';
import { colors } from '../theme/tokens';
export function AuthForm({ signUp = false }: { signUp?: boolean }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState('');
  const action = useAction();
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const submit = () =>
    action.run(async () => {
      const values = (signUp ? authSchema : signInSchema).parse({ email, password });
      if (signUp && password !== confirm) throw new Error('Your passwords don’t match.');
      const result = signUp
        ? await supabase.auth.signUp({
            ...values,
            options: { emailRedirectTo: authRedirectUrl('auth/callback') },
          })
        : await supabase.auth.signInWithPassword(values);
      if (result.error) throw result.error;
      if (signUp && !result.data.session) {
        setConfirmationEmail(values.email);
        setPassword('');
        setConfirm('');
        return;
      }
      router.replace('/');
    });
  if (confirmationEmail) {
    return (
      <Screen>
        <Card>
          <T variant="h1">Check your email</T>
          <T color={colors.textMuted}>
            We sent a confirmation link to {confirmationEmail}. Open it to finish creating your
            account. If you already have an account, sign in instead.
          </T>
          <Button
            label="Resend confirmation email"
            loading={action.busy}
            onPress={() => {
              void action.run(async () => {
                const { error } = await supabase.auth.resend({
                  type: 'signup',
                  email: confirmationEmail,
                  options: { emailRedirectTo: authRedirectUrl('auth/callback') },
                });
                if (error) throw error;
              }, 'Confirmation email requested. Check your inbox.');
            }}
          />
          {action.error ? <T color={colors.danger}>{action.error}</T> : null}
          <Button
            label="Back to sign in"
            variant="ghost"
            onPress={() => router.replace('/(auth)/sign-in')}
          />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen>
      <View style={{ paddingTop: 32, gap: 24, paddingBottom: 12 }}>
        <LinearGradient
          colors={[colors.primary, '#FF9D65']}
          style={{
            width: 68,
            height: 68,
            borderRadius: 22,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Icon name="today" color={colors.ink} size={36} />
        </LinearGradient>
        <View>
          <T variant="display">{APP_NAME}</T>
          <T color={colors.textMuted} style={{ marginTop: 8 }}>
            Small wins. Big rivalry.
          </T>
        </View>
      </View>
      <Card>
        <T variant="h1">{signUp ? 'Build your winning routine.' : 'Ready to win today?'}</T>
        <T color={colors.textMuted}>
          {signUp
            ? 'A fresh start, with your favourite competitor.'
            : 'Sign in and make your next move.'}
        </T>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="you@example.com"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={signUp ? 'new-password' : 'current-password'}
          placeholder={signUp ? 'At least 8 characters' : 'Your password'}
        />
        {signUp ? (
          <Field
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
          />
        ) : null}
        {action.error ? (
          <T variant="caption" color={colors.danger}>
            {action.error}
          </T>
        ) : null}
        <Button
          label={signUp ? 'Create account' : 'Sign in'}
          loading={action.busy}
          onPress={() => {
            void submit();
          }}
        />
      </Card>
      <Button
        label={signUp ? 'Already playing? Sign in' : 'New here? Create an account'}
        variant="ghost"
        onPress={() => router.replace(signUp ? '/(auth)/sign-in' : '/(auth)/sign-up')}
      />
      {!signUp ? (
        <Button label="Forgot password?" variant="ghost" onPress={() => router.push('/password')} />
      ) : null}
      <T variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
        One routine. Two players. A better every day.
      </T>
    </Screen>
  );
}
