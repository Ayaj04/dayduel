import { Redirect } from 'expo-router';
import { useSession } from '../src/hooks/useSession';
import { useProfile } from '../src/hooks/useProfile';
export default function Index() {
  const { session } = useSession(),
    profile = useProfile();
  return (
    <Redirect
      href={!session ? '/(auth)/sign-in' : !profile.data ? '/onboarding' : '/(tabs)/today'}
    />
  );
}
