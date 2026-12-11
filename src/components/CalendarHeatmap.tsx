import { Pressable, View } from 'react-native';
import { addDays, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns';
import type { Summary } from '../types/db';
import { dateKey, today } from '../lib/dates';
import { colors } from '../theme/tokens';
import { T } from './ui';
export const statusColor = (status?: string) =>
  status === 'holiday'
    ? colors.primary
    : status === 'won'
      ? colors.success
      : status === 'partial'
        ? colors.warning
        : status === 'missed'
          ? colors.danger
          : colors.border;
export function CalendarHeatmap({
  month,
  summaries,
  select,
}: {
  month: Date;
  summaries: Summary[];
  select: (date: string) => void;
}) {
  const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    last = endOfMonth(month),
    rows = Math.ceil((Math.round((last.getTime() - first.getTime()) / 86400000) + 1) / 7);
  const byDate = new Map(summaries.map((s) => [s.summary_date, s]));
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => (
          <T
            key={i}
            variant="caption"
            color={colors.textMuted}
            style={{ flex: 1, textAlign: 'center' }}
          >
            {label}
          </T>
        ))}
      </View>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: 7 }, (_, col) => {
            const date = addDays(first, row * 7 + col),
              key = dateKey(date),
              entry = byDate.get(key),
              inMonth = date.getMonth() === month.getMonth(),
              future = key > today();
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`${format(date, 'd MMMM')}, ${entry?.day_status ?? 'no data'}`}
                disabled={!inMonth || future}
                onPress={() => select(key)}
                style={{
                  flex: 1,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 10,
                  borderWidth: key === today() ? 1 : 0,
                  borderColor: colors.primaryLight,
                  backgroundColor:
                    inMonth && !future ? statusColor(entry?.day_status) : 'transparent',
                  opacity: !inMonth ? 0 : future ? 0.35 : 1,
                }}
              >
                <T
                  variant="caption"
                  color={entry && entry.day_status !== 'open' ? colors.background : colors.text}
                >
                  {format(date, 'd')}
                </T>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
