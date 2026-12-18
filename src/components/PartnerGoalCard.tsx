import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Breakdown } from '../types/db';
import { getPartnerGoalDetails } from '../api/partnerDetails';
import { keys } from '../lib/query';
import { partnerGoalMetrics, partnerLoggedTime } from '../lib/partnerGoals';
import { colors } from '../theme/tokens';
import { Card, T, Loading, layout } from './ui';
import { Button } from './Button';
import { Icon } from './Icon';

export function PartnerGoalCard({
  viewerId,
  ownerId,
  date,
  goal,
  isClosed,
  timezone,
  detailsEnabled,
}: {
  viewerId: string;
  ownerId: string;
  date: string;
  goal: Breakdown;
  isClosed: boolean;
  timezone: string;
  detailsEnabled: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const metrics = partnerGoalMetrics(goal, isClosed);
  const details = useInfiniteQuery({
    queryKey: [...keys.partnerDetails(viewerId), ownerId, date, goal.activity_id],
    queryFn: ({ pageParam, signal }) => getPartnerGoalDetails(ownerId, date, goal.activity_id, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.has_more ? pages.reduce((count, page) => count + page.entries.length, 0) : undefined,
    enabled: expanded && detailsEnabled,
    gcTime: 0,
  });
  const entries = details.data?.pages.flatMap((page) => page.entries) ?? [];
  const first = details.data?.pages[0];
  const accent = colors[goal.category] ?? colors.primary;
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${goal.name}, ${metrics.status}, ${metrics.value} of ${metrics.target} ${goal.unit}. ${expanded ? 'Collapse' : 'Expand'} details`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={{ minHeight: 48, gap: 8 }}
      >
        <View style={layout.between}>
          <View style={[layout.row, { flex: 1 }]}>
            <Icon name={goal.category} size={20} color={accent} />
            <View style={{ flex: 1 }}>
              <T variant="label">{goal.name}</T>
              <T variant="caption" color={colors.textMuted}>
                {goal.category} · {goal.direction === 'at_most' ? 'Daily limit' : 'Daily target'}
              </T>
            </View>
          </View>
          <T variant="label" color={accent}>
            {expanded ? '−' : '+'}
          </T>
        </View>
        <View style={layout.between}>
          <T variant="label">
            {metrics.value} / {metrics.target} {goal.unit}
          </T>
          <T
            variant="caption"
            color={
              metrics.status === 'Limit exceeded' || (isClosed && !goal.met)
                ? colors.danger
                : goal.met
                  ? colors.success
                  : colors.textMuted
            }
          >
            {metrics.percent === null ? metrics.status : `${metrics.percent}%`}
          </T>
        </View>
        <View
          style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}
        >
          <View style={{ width: `${metrics.barPercent}%`, height: 6, backgroundColor: accent }} />
        </View>
        <T variant="caption" color={colors.textMuted}>
          {metrics.remainingLabel}
          {metrics.percent === null
            ? ` · ${metrics.barPercent}% allowance used`
            : ` · ${metrics.status}`}
        </T>
      </Pressable>
      {expanded ? (
        <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          {!detailsEnabled ? (
            <T color={colors.textMuted}>Your partner has not enabled activity detail sharing.</T>
          ) : details.isPending ? (
            <Loading label="Loading shared entries…" />
          ) : details.error ? (
            <>
              <T color={colors.danger}>Could not load shared entries.</T>
              <Button label="Retry" variant="secondary" onPress={() => void details.refetch()} />
            </>
          ) : (
            <>
              <T variant="caption" color={colors.textMuted}>
                {first?.session_count ?? 0} recorded sessions · Logged times in {timezone}
              </T>
              {first?.target_logged_at && goal.direction === 'at_least' ? (
                <T variant="caption" color={colors.success}>
                  Target logged at {partnerLoggedTime(first.target_logged_at, timezone)}
                </T>
              ) : null}
              {entries.length ? (
                entries.map((entry) => (
                  <View key={entry.id} style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ width: 3, borderRadius: 2, backgroundColor: accent }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="label">
                        {entry.value} {goal.unit}
                      </T>
                      <T variant="caption" color={colors.textMuted}>
                        Logged at {partnerLoggedTime(entry.logged_at, timezone)}
                        {entry.source === 'timer' ? ' · Timer entry' : ''}
                      </T>
                      {entry.description ? (
                        <T>{entry.description}</T>
                      ) : (
                        <T variant="caption" color={colors.textMuted}>
                          No description shared
                        </T>
                      )}
                    </View>
                  </View>
                ))
              ) : (
                <T color={colors.textMuted}>No entries were recorded for this goal.</T>
              )}
              {details.hasNextPage ? (
                <Button
                  label="View more entries"
                  variant="secondary"
                  loading={details.isFetchingNextPage}
                  onPress={() => void details.fetchNextPage()}
                />
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </Card>
  );
}
