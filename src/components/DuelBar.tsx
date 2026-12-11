import { View } from 'react-native';
import { colors } from '../theme/tokens';
export function DuelBar({ mine, theirs }: { mine: number; theirs: number }) {
  const share = mine + theirs ? mine / (mine + theirs) : 0.5;
  return (
    <View
      accessibilityLabel={`You ${mine}, partner ${theirs} points`}
      style={{
        height: 10,
        borderRadius: 8,
        flexDirection: 'row',
        overflow: 'hidden',
        backgroundColor: colors.border,
      }}
    >
      <View style={{ width: `${share * 100}%`, backgroundColor: colors.success }} />
      <View style={{ flex: 1, backgroundColor: colors.primary }} />
    </View>
  );
}
