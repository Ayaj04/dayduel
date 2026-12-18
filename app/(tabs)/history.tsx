import { useState } from 'react';
import { View } from 'react-native';
import {
  addMonths,
  differenceInCalendarMonths,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
} from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { getHistoryView } from '../../src/api/summaries';
import { useUserId } from '../../src/hooks/useSession';
import { freshness } from '../../src/lib/query';
import { usePersonalSnapshot } from '../../src/lib/personalCache';
import { useProfile } from '../../src/hooks/useProfile';
import { hasCharacterAvatar } from '../../src/avatars/catalog';
import { CharacterSticker } from '../../src/components/CharacterSticker';
import { weeklyPoints } from '../../src/lib/scoring';
import { today, weekStart, shiftDate, prettyDate } from '../../src/lib/dates';
import {
  Screen,
  Heading,
  Card,
  T,
  Loading,
  ErrorState,
  EmptyState,
  layout,
} from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Sheet } from '../../src/components/Sheet';
import { CalendarHeatmap, statusColor } from '../../src/components/CalendarHeatmap';
import { colors } from '../../src/theme/tokens';
import { ScoreBreakdown } from '../../src/components/ScoreBreakdown';
export default function History() {
  const focused = useIsFocused();
  const id = useUserId();
  const profile = useProfile();
  const [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<string | null>(null);
  const month = addMonths(startOfMonth(new Date()), offset),
    monthKey = format(month, 'yyyy-MM');
  const cacheReady = usePersonalSnapshot(id, `history:${monthKey}`, ['history-view', id, monthKey]);
  const query = useQuery({
    queryKey: ['history-view', id, monthKey],
    queryFn: ({ signal }) =>
      getHistoryView(
        id,
        format(month, 'yyyy-MM-dd'),
        format(endOfMonth(month), 'yyyy-MM-dd'),
        today(),
        signal,
      ),
    enabled: !!id && focused && cacheReady,
    staleTime: freshness.history,
    gcTime: 7 * 24 * 60 * 60_000,
  });
  const summaries = query.data?.summaries ?? [];
  const overview = query.data?.overview;
  const summary = summaries.find((s) => s.summary_date === selected),
    studyMinutes = summaries
      .filter((s) => s.summary_date.startsWith(monthKey))
      .reduce(
        (sum, s) =>
          sum +
          s.breakdown
            .filter((b) => b.category === 'study' && b.unit === 'minutes')
            .reduce((v, b) => v + b.value, 0),
        0,
      );
  return (
    <Screen>
      <Heading title="Your track record" subtitle="Every day tells a little of your story." />
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState
          retry={() => {
            void query.refetch();
          }}
        />
      ) : (
        <>
          <Card>
            <View style={layout.between}>
              <Button
                label="Previous"
                icon="back"
                variant="ghost"
                disabled={
                  offset <=
                  -Math.max(
                    0,
                    differenceInCalendarMonths(
                      new Date(),
                      parseISO(profile.data?.created_at ?? new Date().toISOString()),
                    ),
                  )
                }
                onPress={() => setOffset(offset - 1)}
              />
              <T variant="label">{format(month, 'MMM yyyy')}</T>
              <Button
                label="Next"
                icon="next"
                variant="ghost"
                disabled={offset >= 0}
                onPress={() => setOffset(offset + 1)}
              />
            </View>
            <CalendarHeatmap month={month} summaries={summaries} select={setSelected} />
            <View style={layout.wrap}>
              {[
                ['Won', 'won'],
                ['Partial', 'partial'],
                ['Missed', 'missed'],
                ['Holiday', 'holiday'],
                ['No data', 'none'],
              ].map(([label, status]) => (
                <View key={label} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      backgroundColor: statusColor(status),
                    }}
                  />
                  <T variant="caption" color={colors.textMuted}>
                    {label}
                  </T>
                </View>
              ))}
            </View>
            <T variant="caption" color={colors.textMuted}>
              Today stays open until midnight. Tap a day for details.
            </T>
          </Card>
          <Card>
            <T variant="h2">Eight weeks of progress</T>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {Array.from({ length: 8 }, (_, i) => {
                const start = shiftDate(weekStart(today()), (i - 7) * 7),
                  points = weeklyPoints(summaries, start);
                return (
                  <View key={start} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
                    <T variant="caption" color={colors.textMuted}>
                      {points}
                    </T>
                    <View style={{ height: 100, justifyContent: 'flex-end', width: '70%' }}>
                      <View
                        style={{
                          height: Math.max(3, points / 7),
                          backgroundColor: i === 7 ? colors.success : colors.primary,
                          borderRadius: 4,
                        }}
                      />
                    </View>
                    <T variant="caption" color={colors.textMuted} style={{ fontSize: 10 }}>
                      {prettyDate(start, 'd/M')}
                    </T>
                  </View>
                );
              })}
            </View>
          </Card>
          <Card>
            <T variant="h2">Your momentum</T>
            {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
              <View style={layout.row}>
                <CharacterSticker
                  pose={(overview?.current_streak ?? 0) >= 3 ? 'streak' : 'proud'}
                  size={78}
                  avatar={profile.data.avatar_emoji}
                />
                <T color={colors.textMuted} style={{ flex: 1 }}>
                  {(overview?.current_streak ?? 0) >= 3
                    ? 'Your character is cheering for your streak.'
                    : 'Every good day adds up.'}
                </T>
              </View>
            ) : null}
            {[
              ['Current streak', `${overview?.current_streak ?? 0} days`],
              ['Best streak', `${overview?.best_streak ?? 0} days`],
              ['Excellent days', `${overview?.excellent_days ?? 0}`],
              ['Bonus XP earned', `${overview?.bonus_xp ?? 0} points`],
              [`Study · ${format(month, 'MMM')}`, `${(studyMinutes / 60).toFixed(1)} hours`],
            ].map(([label, value]) => (
              <View key={label} style={layout.between}>
                <T color={colors.textMuted}>{label}</T>
                <T variant="label">{value}</T>
              </View>
            ))}
          </Card>
        </>
      )}
      <Sheet
        visible={!!selected}
        title={selected ? prettyDate(selected, 'EEEE, d MMMM') : 'Day details'}
        onClose={() => setSelected(null)}
      >
        {summary ? (
          <>
            <View style={layout.between}>
              <T variant="display" color={colors.success}>
                {summary.points} pts
              </T>
              <T variant="label">{summary.day_status.toUpperCase()}</T>
            </View>
            <T color={colors.textMuted}>
              {summary.goals_met} of {summary.goals_total} goals met
            </T>
            <ScoreBreakdown summary={summary} />
            {summary.breakdown.map((b) => (
              <View key={b.activity_id} style={layout.between}>
                <View style={{ flex: 1 }}>
                  <T variant="label">{b.name}</T>
                  <T variant="caption" color={colors.textMuted}>
                    {b.value} / {b.target} {b.unit === 'minutes' ? 'min' : ''}
                  </T>
                </View>
                <T color={b.met ? colors.success : colors.textMuted}>
                  {b.points} pts{b.met ? ' · met' : ''}
                </T>
              </View>
            ))}
          </>
        ) : (
          <EmptyState
            title="No story here yet."
            description="Your history appears as you log and close days."
          />
        )}
      </Sheet>
    </Screen>
  );
}
