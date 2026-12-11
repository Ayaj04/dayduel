import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { type AvatarId, type StickerPose } from '../avatars/catalog';
import { CharacterSticker } from './CharacterSticker';
import { Button } from './Button';
import { T } from './ui';
import { colors, font } from '../theme/tokens';

export function CharacterCompanion({
  pose,
  avatar,
  message,
  actionLabel,
  onPress,
  onLogActivity,
  points,
  met,
  total,
  holiday = false,
}: {
  pose: StickerPose;
  avatar: AvatarId;
  message: string;
  actionLabel: string;
  onPress: () => void;
  onLogActivity: () => void;
  points: number;
  met: number;
  total: number;
  holiday?: boolean;
}) {
  const progress = total > 0 ? Math.min(1, met / total) : 0;
  const completedMilestones = Math.floor(progress * 4);
  return (
    <Animated.View
      entering={FadeInDown.duration(350).reduceMotion(ReduceMotion.System)}
      style={styles.hero}
    >
      <View style={styles.eyebrowRow}>
        <View style={styles.spark} />
        <T variant="label" color={colors.success} style={styles.eyebrow}>
          YOUR DAY, YOUR STORY
        </T>
      </View>
      <View style={styles.mainRow}>
        <View style={styles.scoreColumn}>
          <T style={styles.score}>{holiday ? 'Rest' : points}</T>
          <T variant="caption" color={colors.textMuted}>
            {holiday ? 'Streak protected' : 'of 100 points today'}
          </T>
          <View style={styles.speech}>
            <T color={colors.ink} style={styles.speechText}>
              {message}
            </T>
          </View>
        </View>
        <CharacterSticker pose={pose} size={136} avatar={avatar} style={styles.sticker} />
      </View>
      {!holiday && total > 0 ? (
        <>
          <View style={styles.milestones} accessibilityLabel={`${met} of ${total} goals met`}>
            {Array.from({ length: 4 }, (_, index) => (
              <View key={index} style={styles.milestoneItem}>
                <View
                  style={[styles.milestone, index < completedMilestones && styles.milestoneDone]}
                >
                  <T
                    color={index < completedMilestones ? colors.ink : colors.textMuted}
                    style={styles.milestoneText}
                  >
                    {index < completedMilestones ? '✓' : index + 1}
                  </T>
                </View>
              </View>
            ))}
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <T variant="caption" color={colors.textMuted}>
            {met} of {total} goals met
          </T>
          <Button
            label="Log activity"
            icon="plus"
            onPress={onLogActivity}
            style={styles.logButton}
          />
        </>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onPress();
        }}
        style={styles.link}
      >
        <T variant="label" color={colors.primaryLight}>
          {actionLabel} →
        </T>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 12,
    overflow: 'hidden',
  },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spark: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  eyebrow: { fontSize: 11, letterSpacing: 1.7 },
  mainRow: { flexDirection: 'row', minHeight: 152, alignItems: 'center' },
  scoreColumn: { flex: 1, zIndex: 1, gap: 3 },
  score: {
    color: colors.text,
    fontFamily: font.display,
    fontWeight: '700',
    fontSize: 60,
    lineHeight: 66,
  },
  speech: {
    backgroundColor: colors.paper,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
    alignSelf: 'flex-start',
    maxWidth: 190,
  },
  speechText: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  sticker: { marginRight: -10 },
  milestones: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  milestoneItem: { flex: 1, alignItems: 'center' },
  milestone: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneDone: { backgroundColor: colors.success, borderColor: colors.success },
  milestoneText: { fontFamily: font.bold, fontSize: 13 },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 5, backgroundColor: colors.success },
  logButton: { marginTop: 2 },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
});
