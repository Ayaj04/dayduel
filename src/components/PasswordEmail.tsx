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
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Button
          label="Send reset email"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              const { error } = await supabase.auth.resetPasswordForEmail(
                emailSchema.parse(email),
                {
                  redirectTo: authRedirectUrl('reset-password'),
                },
              );
              if (error) throw error;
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
