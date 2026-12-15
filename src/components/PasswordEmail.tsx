import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { authRedirectUrl } from '../lib/authRedirect';
import { emailSchema } from '../lib/validation';
import { Screen, Heading, Card, Field, T } from './ui';
import { Button } from './Button';
import { useAction } from '../hooks/useAction';
import { colors } from '../theme/tokens';
export function PasswordEmail({ initialEmail = '' }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const action = useAction();
  return (
    <Screen>
      <Heading title="Reset password" subtitle="We’ll email you a secure reset link." back />
      <Card>
        <Field
          label="Account email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            setSent(false);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Button
          label="Send reset email"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              setSent(false);
              const { error } = await supabase.auth.resetPasswordForEmail(
                emailSchema.parse(email),
                {
                  redirectTo: authRedirectUrl('reset-password'),
                },
              );
              if (error) {
                if (error.status === 429) throw new Error('Too many requests. Try again later.');
                if (error.name === 'AuthRetryableFetchError' || error.status === 0)
                  throw new Error('Could not connect. Check your connection and try again.');
                throw new Error('Could not send a reset email. Please try again.');
              }
              setSent(true);
            });
          }}
        />
        {sent ? (
          <T color={colors.success}>
            If this email has an account, a reset link is on its way. Open it on this device.
          </T>
        ) : null}
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Card>
    </Screen>
  );
}
