import { View } from 'react-native';
import { colors } from '../theme/tokens';
import { T } from './ui';
export function StatChip({ label, color = colors.text }: { label: string; color?: string }) {
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
      }}
    >
      <T variant="caption" color={color}>
        {label}
      </T>
    </View>
  );
}
