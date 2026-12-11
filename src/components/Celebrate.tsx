import ConfettiCannon from 'react-native-confetti-cannon';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { View, useWindowDimensions } from 'react-native';
import { colors } from '../theme/tokens';
export function Celebrate({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) onDone();
  }, [reduceMotion, onDone]);
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, zIndex: 90 }}>
      <ConfettiCannon
        count={55}
        origin={{ x: width / 2, y: 0 }}
        fadeOut
        fallSpeed={2400}
        colors={[colors.success, colors.primary, colors.food]}
        onAnimationEnd={onDone}
      />
    </View>
  );
}
