import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '../src/lib/query';
import { isConfigured, supabase } from '../src/lib/supabase';
import { SessionProvider, useSession } from '../src/hooks/useSession';
import { useProfile } from '../src/hooks/useProfile';
import { useDayCloser } from '../src/hooks/useDayCloser';
import { useRealtimeSync } from '../src/hooks/useRealtimeSync';
import { pinSettings } from '../src/lib/pin';
import { useLockStore } from '../src/store/lockStore';
import { loadReminders, scheduleReminders } from '../src/lib/notifications';
import { ToastHost, toast } from '../src/components/Toast';
import { Card, Heading, Loading, Screen, T, ErrorState } from '../src/components/ui';
import { Button } from '../src/components/Button';
import { Icon } from '../src/components/Icon';
import { colors } from '../src/theme/tokens';

function LiveServices({ userId }: { userId: string }) {
  useDayCloser(userId);
  useRealtimeSync(userId);
  useEffect(() => {
    let active = true;
    void pinSettings(userId)
      .then((settings) => {
        if (active) useLockStore.getState().setConfigured(settings.configured, settings.biometric);
      })
      .catch(() => toast('Could not read Partner View lock.', 'error'));
    void loadReminders()
      .then((settings) => (active ? scheduleReminders(settings) : undefined))
      .catch(() => toast('Reminders need attention in Settings.', 'error'));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') useLockStore.getState().lock();
    });
    return () => {
      active = false;
      subscription.remove();
      useLockStore.getState().reset();
    };
  }, [userId]);
  return null;
}
function Setup() {
  return (
    <Screen>
      <Heading title="DayDuel" subtitle="Your daily routine. A little friendly rivalry." />
      <Card>
        <Icon name="today" color={colors.primaryLight} size={40} />
        <T variant="h1">Let’s connect your duo.</T>
        <T color={colors.textMuted}>
          This app needs your Supabase project before you can create an account.
        </T>
        <T variant="label">1. Create a Supabase project</T>
        <T variant="caption" color={colors.textMuted}>
          Enable email/password sign-in and configure your email redirect URLs.
        </T>
        <T variant="label">2. Apply the SQL migrations</T>
        <T variant="caption" color={colors.textMuted}>
          Run the migrations listed in README.md in order in the SQL Editor.
        </T>
        <T variant="label">3. Add your public project credentials</T>
        <T variant="caption" color={colors.textMuted}>
          Copy .env.example to .env, fill in the project URL and publishable key, and restart Expo.
        </T>
      </Card>
      <T variant="caption" color={colors.textMuted}>
        Full setup and Android build instructions are in README.md.
      </T>
    </Screen>
  );
}
function SessionGate() {
  const { session, loading, error, retry } = useSession(),
    profile = useProfile();
  const pathname = usePathname();
  const emailRoute = pathname === '/auth/callback' || pathname === '/reset-password';
  if (!isConfigured) return <Setup />;
  if (loading || (!emailRoute && session && profile.isPending))
    return (
      <Screen>
        <Loading label="Getting DayDuel ready…" />
      </Screen>
    );
  if (error || (!emailRoute && session && profile.error))
    return (
      <Screen>
        <ErrorState
          message={error ?? profile.error?.message}
          retry={() => {
            if (error) retry();
            else void profile.refetch();
          }}
        />
        {session ? (
          <Button
            label="Sign out"
            variant="ghost"
            onPress={() => {
              void supabase.auth.signOut({ scope: 'local' }).then(({ error: signOutError }) => {
                if (signOutError) toast(signOutError.message, 'error');
              });
            }}
          />
        ) : null}
      </Screen>
    );
  const authenticated = !!session,
    onboarded = authenticated && !!profile.data;
  return (
    <>
      {onboarded && !emailRoute ? (
        <LiveServices key={session.user.id} userId={session.user.id} />
      ) : null}
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="password" />
        <Stack.Protected guard={!authenticated}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={authenticated && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="holidays" />
          <Stack.Screen name="character" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="partner-space-pin" />
          <Stack.Screen name="activity/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="timer" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goals/index" />
          <Stack.Screen name="goals/edit" />
          <Stack.Protected guard={profile.data?.partner_space_enabled ?? false}>
            <Stack.Screen name="partner/pair" />
            <Stack.Screen name="partner/unlock" options={{ presentation: 'modal' }} />
            <Stack.Screen name="partner/pin-setup" />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </>
  );
}
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: colors.background }}>
            {fontsLoaded || fontError ? <SessionGate /> : <Loading label="DayDuel" />}
            <ToastHost />
          </View>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
