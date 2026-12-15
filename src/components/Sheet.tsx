import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PropsWithChildren } from 'react';
import { T } from './ui';
import { Button } from './Button';
import { colors } from '../theme/tokens';
import { KeyboardAwareScrollView } from './KeyboardAwareScrollView';
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (Keyboard.isVisible()) Keyboard.dismiss();
        else onClose();
      }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <Pressable
          accessibilityLabel="Dismiss dialog"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <T variant="h2" style={{ flex: 1 }}>
              {title}
            </T>
            <Button label="Close" variant="ghost" onPress={onClose} />
          </View>
          <KeyboardAwareScrollView
            style={styles.scroll}
            contentContainerStyle={{ gap: 20, paddingBottom: 24 }}
          >
            {children}
          </KeyboardAwareScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000099' },
  sheet: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    maxHeight: '85%',
    flexShrink: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
  },
  scroll: { flexShrink: 1 },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginTop: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 12 },
});
