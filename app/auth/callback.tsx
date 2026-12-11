import { Redirect, router } from 'expo-router';
import { useAuthLink } from '../../src/hooks/useAuthLink';
import { Card, Heading, Loading, Screen, T } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { colors } from '../../src/theme/tokens';

export default function AuthCallback() {
  const { ready, error } = useAuthLink('auth/callback');
  if (ready) return <Redirect href="/" />;
  return (
    <Screen>
      <Heading title="Confirm your email" />
      <Card>
        {error ? (
          <>
            <T color={colors.danger}>{error}</T>
            <Button label="Back to sign in" onPress={() => router.replace('/')} />
          </>
        ) : (
          <Loading label="Confirming your email…" />
        )}
      </Card>
    </Screen>
  );
}
