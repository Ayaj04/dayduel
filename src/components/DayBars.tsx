import { View } from 'react-native';
import type { Summary } from '../types/db';
import { shiftDate, today, prettyDate } from '../lib/dates';
import { colors } from '../theme/tokens';
import { T } from './ui';
export function DayBars({
  start,
  mine,
  theirs,
}: {
  start: string;
  mine: Summary[];
  theirs: Summary[];
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
      {Array.from({ length: 7 }, (_, i) => {
        const date = shiftDate(start, i),
          my = mine.find((s) => s.summary_date === date)?.points ?? 0,
          their = theirs.find((s) => s.summary_date === date)?.points ?? 0;
        return (
          <View
            key={date}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: 10,
              paddingVertical: 8,
              backgroundColor: date === today() ? colors.surfaceHigh : 'transparent',
              borderRadius: 12,
            }}
            accessibilityLabel={`${prettyDate(date)}: you ${my}, partner ${their}`}
          >
            <View style={{ height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
              <View
                style={{
                  width: 9,
                  height: Math.max(3, my),
                  backgroundColor: colors.success,
                  borderRadius: 4,
                }}
              />
              <View
                style={{
                  width: 9,
                  height: Math.max(3, their),
                  backgroundColor: colors.primary,
                  borderRadius: 4,
                }}
              />
            </View>
            <T variant="caption" color={date === today() ? colors.text : colors.textMuted}>
              {prettyDate(date, 'EEEEE')}
            </T>
          </View>
        );
      })}
    </View>
  );
}
