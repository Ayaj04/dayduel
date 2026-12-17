import { useRef, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useSegments } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { colors, font } from '../theme/tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { KeyboardAwareScrollView, useRevealFocusedInput } from './KeyboardAwareScrollView';
export function T({
  variant = 'body',
  color,
  style,
  ...props
}: TextProps & {
  variant?: 'body' | 'caption' | 'h1' | 'h2' | 'display' | 'label';
  color?: string;
}) {
  return (
    <Text {...props} style={[styles.text, styles[variant], color ? { color } : undefined, style]} />
  );
}
export function Screen({
  children,
  refresh,
  refreshing = false,
  scroll = true,
}: PropsWithChildren<{ refresh?: () => void; refreshing?: boolean; scroll?: boolean }>) {
  const segments = useSegments();
  const inTabNavigator = segments[0] === '(tabs)';
  const content = scroll ? (
    <KeyboardAwareScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        refresh ? (
          <RefreshControl
            tintColor={colors.success}
            colors={[colors.success]}
            onRefresh={refresh}
            refreshing={refreshing}
          />
        ) : undefined
      }
    >
      {children}
    </KeyboardAwareScrollView>
  ) : (
    <View style={[styles.content, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView
      edges={inTabNavigator ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
      style={styles.screen}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Heading({
  title,
  subtitle,
  action,
  back = false,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  back?: boolean;
}) {
  return (
    <View style={{ marginBottom: 8, gap: 8 }}>
      {back ? (
        <Button
          label="Back"
          icon="back"
          variant="ghost"
          style={{ alignSelf: 'flex-start', marginLeft: -12 }}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/today'))}
        />
      ) : null}
      <T variant="caption" color={colors.success} style={styles.eyebrow}>
        DAYDUEL / {title.toUpperCase()}
      </T>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <T variant="h1">{title}</T>
          {subtitle ? (
            <T color={colors.textMuted} style={{ marginTop: 8 }}>
              {subtitle}
            </T>
          ) : null}
        </View>
        {action}
      </View>
    </View>
  );
}
export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}
export function Field({
  label,
  error,
  style,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const reveal = useRevealFocusedInput();
  return (
    <View style={{ gap: 8 }}>
      <T variant="label">{label}</T>
      <TextInput
        ref={input}
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primaryLight}
        {...props}
        onFocus={(event) => {
          props.onFocus?.(event);
          if (input.current) reveal?.focus(input.current);
        }}
        onBlur={(event) => {
          props.onBlur?.(event);
          if (input.current) reveal?.blur(input.current);
        }}
        style={[
          styles.input,
          props.multiline ? styles.multilineInput : undefined,
          error ? { borderColor: colors.danger } : undefined,
          style,
        ]}
      />
      {error ? (
        <T variant="caption" color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
export function Loading({ label = 'Loading your day…' }: { label?: string }) {
  return (
    <View style={styles.state}>
      <ActivityIndicator color={colors.success} size="large" />
      <T color={colors.textMuted}>{label}</T>
    </View>
  );
}
export function ErrorState({
  message = 'Could not load this just yet.',
  retry,
}: {
  message?: string;
  retry: () => void;
}) {
  return (
    <Card>
      <T variant="h2">Let’s try that again</T>
      <T color={colors.textMuted}>{message}</T>
      <Button label="Retry" onPress={retry} />
    </Card>
  );
}
export function EmptyState({
  icon = 'today',
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.state}>
      <Icon name={icon} size={40} color={colors.primaryLight} />
      <T variant="h2" style={{ textAlign: 'center' }}>
        {title}
      </T>
      {description ? (
        <T color={colors.textMuted} style={{ textAlign: 'center' }}>
          {description}
        </T>
      ) : null}
      {action}
    </View>
  );
}
export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}
export const layout = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
const styles = StyleSheet.create({
  eyebrow: { fontSize: 10, letterSpacing: 1.7, fontFamily: font.bold },
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 40,
    gap: 20,
  },
  text: { color: colors.text, fontFamily: font.regular },
  body: { fontSize: 16, lineHeight: 24 },
  caption: { fontSize: 13, lineHeight: 19 },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  h1: {
    fontFamily: font.display,
    fontWeight: '700',
    fontSize: 31,
    lineHeight: 39,
    letterSpacing: -0.8,
  },
  h2: { fontFamily: font.semibold, fontSize: 21, lineHeight: 28, letterSpacing: -0.4 },
  display: {
    fontFamily: font.display,
    fontWeight: '700',
    fontSize: 42,
    lineHeight: 50,
    letterSpacing: -1.5,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 26,
    padding: 20,
    gap: 16,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: font.regular,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  multilineInput: { minHeight: 100, maxHeight: 180, textAlignVertical: 'top' },
  state: { paddingVertical: 32, paddingHorizontal: 20, gap: 16, alignItems: 'center' },
});
