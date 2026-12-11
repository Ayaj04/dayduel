import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { T } from './ui';
import { colors } from '../theme/tokens';
const useToast = create<{ message: string; kind: 'success' | 'error'; nonce: number }>(() => ({
  message: '',
  kind: 'success',
  nonce: 0,
}));
export const toast = (message: string, kind: 'success' | 'error' = 'success') =>
  useToast.setState({ message, kind, nonce: Date.now() });
export function ToastHost() {
  const { message, kind, nonce } = useToast();
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => useToast.setState({ message: '' }), 4500);
    return () => clearTimeout(timeout);
  }, [message, nonce]);
  if (!message) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.toast, { borderColor: kind === 'error' ? colors.danger : colors.success }]}
      accessibilityLiveRegion="polite"
    >
      <T variant="label">{message}</T>
    </View>
  );
}
const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 100,
    maxWidth: 580,
    alignSelf: 'center',
    padding: 16,
    borderWidth: 1,
    borderRadius: 16,
    backgroundColor: colors.surfaceHigh,
    zIndex: 100,
  },
});
