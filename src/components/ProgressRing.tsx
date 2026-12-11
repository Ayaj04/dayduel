import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { T } from './ui';
import { colors, font } from '../theme/tokens';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export function ProgressRing({
  points,
  met,
  total,
}: {
  points: number;
  met: number;
  total: number;
}) {
  const progress = useSharedValue(0),
    radius = 104,
    circumference = 2 * Math.PI * radius;
  useEffect(() => {
    progress.value = withTiming(Math.min(points, 100) / 100, { duration: 600 });
  }, [points, progress]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));
  return (
    <View
      style={styles.container}
      accessibilityLabel={`${points} of 100 points, ${met} of ${total} goals met`}
    >
      <Svg width={240} height={240} viewBox="0 0 240 240">
        <Circle cx={120} cy={120} r={radius} fill="none" stroke={colors.border} strokeWidth={10} />
        <AnimatedCircle
          cx={120}
          cy={120}
          r={radius}
          fill="none"
          stroke={colors.success}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={circumference}
          transform="rotate(-90 120 120)"
          animatedProps={animatedProps}
        />
      </Svg>
      <View style={styles.label}>
        <T style={styles.score}>{points}</T>
        <T color={colors.textMuted}>/ 100 points</T>
        <T variant="caption" color={colors.textMuted} style={{ marginTop: 12 }}>
          {met} of {total} goals met
        </T>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { alignSelf: 'center', width: 240, height: 240, marginVertical: 4 },
  label: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  score: { fontFamily: font.bold, fontSize: 64, lineHeight: 74, letterSpacing: -3 },
});
