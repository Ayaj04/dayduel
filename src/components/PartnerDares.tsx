import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { usePartnerState } from '../hooks/usePartnerState';
import { useUserId } from '../hooks/useSession';
import { keys, queryClient } from '../lib/query';
import { colors } from '../theme/tokens';
import { prettyDate } from '../lib/dates';
import {
  calendarDaysRemaining,
  filteredPartnerDares,
  partnerDareCounts,
  partnerDareStatus,
  partnerLocalDate,
  type PartnerDareFilter,
} from '../lib/partnerDares';
import type { DareCategory, Penalty, PenaltyCard } from '../types/db';
import { Button } from './Button';
import { Icon } from './Icon';
import { ProfilePortrait } from './ProfilePortrait';
import { Card, EmptyState, ErrorState, Loading, T, layout } from './ui';

const filterLabels: Record<PartnerDareFilter, string> = {
  pending: 'Pending',
  done: 'Completed',
  expired: 'Expired',
  all: 'All',
};

function timestamp(value: string, timezone: string) {
  return new Date(value).toLocaleString('en-IN', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function sourceLabel(dare: Penalty, viewerId: string) {
  if (dare.assignment_source === 'automatic') return 'Automatically assigned';
  if (dare.assignment_source === 'partner_choice_token')
    return dare.assigned_by === viewerId
      ? 'Your Choice Token dare, accepted by your partner'
      : 'Choice Token dare';
  if (dare.assigned_by === viewerId) return 'Assigned by you from the shared pool';
  return 'Partner-selected dare';
}

const categoryIcon: Record<DareCategory, 'exercise' | 'study' | 'dares' | 'social'> = {
  fitness: 'exercise',
  study: 'study',
  fun: 'dares',
  social: 'social',
};

function PartnerDareCard({
  dare,
  viewerId,
  localDate,
  timezone,
  category,
}: {
  dare: Penalty;
  viewerId: string;
  localDate: string;
  timezone: string;
  category?: DareCategory;
}) {
  const [expanded, setExpanded] = useState(false);
  const status = partnerDareStatus(dare, localDate);
  const statusColor =
    status === 'done' ? colors.success : status === 'expired' ? colors.danger : colors.warning;
  const remaining = calendarDaysRemaining(dare.due_date, localDate);
  const dueLabel =
    status === 'pending'
      ? remaining === 0
        ? 'Due today'
        : `Due in ${remaining} day${remaining === 1 ? '' : 's'}`
      : status === 'expired'
        ? 'Deadline passed'
        : 'Completed';
  return (
    <Card style={{ borderColor: statusColor }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${dare.title}, ${filterLabels[status]}, show details`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={{ gap: 10 }}
      >
        <View style={layout.between}>
          <View style={layout.row}>
            <Icon
              name={category ? categoryIcon[category] : status === 'done' ? 'check' : 'dares'}
              color={statusColor}
              size={22}
            />
            <T variant="caption" color={statusColor}>
              {filterLabels[status].toUpperCase()}
            </T>
          </View>
          <T variant="caption" color={colors.textMuted}>
            {expanded ? 'Less' : 'Details'} {expanded ? '−' : '+'}
          </T>
        </View>
        <T variant="h2">{dare.title}</T>
        <T variant="caption" color={colors.textMuted}>
          {sourceLabel(dare, viewerId)}
        </T>
        <View style={layout.between}>
          <T variant="caption" color={statusColor}>
            {dueLabel}
          </T>
          <T variant="caption" color={colors.textMuted}>
            Due {prettyDate(dare.due_date, 'd MMM yyyy')}
          </T>
        </View>
        {expanded ? (
          <View
            style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}
          >
            {dare.description ? <T color={colors.textMuted}>{dare.description}</T> : null}
            <T variant="caption" color={colors.textMuted}>
              Assigned {timestamp(dare.created_at, timezone)}
            </T>
            {dare.source_date ? (
              <T variant="caption" color={colors.textMuted}>
                Incomplete day: {prettyDate(dare.source_date, 'd MMM yyyy')}
              </T>
            ) : null}
            <T variant="caption" color={colors.textMuted}>
              Deadline: end of {prettyDate(dare.due_date, 'd MMM yyyy')} in your partner’s time zone
            </T>
            {dare.status === 'done' && dare.completed_at ? (
              <T variant="caption" color={colors.success}>
                Finished {timestamp(dare.completed_at, timezone)}
              </T>
            ) : null}
          </View>
        ) : null}
      </Pressable>
    </Card>
  );
}

export function PartnerDares({ cards = [], active = true }: { cards?: PenaltyCard[]; active?: boolean }) {
  const viewerId = useUserId();
  const partner = usePartnerState({ active, includeSummaries: false });
  const [filter, setFilter] = useState<PartnerDareFilter>('pending');
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      // A filtered Realtime DELETE can lack a visible old row. Refresh only
      // while this section is open, so hard deletion clears the list promptly.
      const timer = setInterval(() => {
        setNow(new Date());
        if (partner.partnerId)
          void queryClient.invalidateQueries({
            queryKey: [...keys.partner(viewerId), partner.partnerId, 'penalties'],
          });
      }, 60_000);
      return () => clearInterval(timer);
    }, [viewerId, partner.partnerId]),
  );
  if (partner.state === 'disabled') return null;
  if (partner.state === 'loading' || (partner.state === 'visible' && partner.loading))
    return <Loading label="Loading partner dares…" />;
  if (partner.state === 'error' || partner.error)
    return <ErrorState message="Could not load your partner’s dares." retry={partner.retry} />;
  if (partner.state === 'no_partnership' || partner.state === 'pending')
    return (
      <EmptyState
        icon="duel"
        title="No active partner yet"
        description="Pair in Duel to see each other’s dares."
      />
    );
  if (partner.state === 'not_shared')
    return (
      <EmptyState
        icon="lock"
        title="Partner dares are unavailable"
        description="Both Partner Space switches and sharing need to be on."
      />
    );
  const profile = partner.profile;
  if (!profile) return null;
  const timezone = profile.timezone || 'Asia/Kolkata';
  const localDate = partnerLocalDate(now, timezone);
  const dares = partner.penalties ?? [];
  const counts = partnerDareCounts(dares, localDate);
  const visible = filteredPartnerDares(dares, filter, localDate);
  const waiting = (partner.windows ?? []).filter(
    (window) => window.status === 'awaiting_partner_assignment',
  );
  const statistics = [
    ['Allocated', counts.all, colors.primaryLight],
    ['Pending', counts.pending, colors.warning],
    ['Completed', counts.done, colors.success],
    ['Expired', counts.expired, colors.danger],
  ] as const;
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <View style={layout.row}>
          <ProfilePortrait profile={profile} size={60} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="h2">{profile.display_name}</T>
            <T variant="caption" color={colors.textMuted}>
              Partner’s assigned dares · read only
            </T>
          </View>
        </View>
        <View style={[layout.wrap, { marginTop: 12 }]}>
          {statistics.map(([label, count, color]) => (
            <View
              key={label}
              style={{
                minWidth: '46%',
                flexGrow: 1,
                borderRadius: 14,
                backgroundColor: colors.surfaceHigh,
                padding: 12,
              }}
            >
              <T variant="h2" color={color}>
                {count}
              </T>
              <T variant="caption" color={colors.textMuted}>
                {label}
              </T>
            </View>
          ))}
        </View>
      </Card>
      {waiting.length ? (
        <Card>
          <T variant="h2">Awaiting dare assignment</T>
          <T variant="caption" color={colors.textMuted}>
            These incomplete days are not assigned dares and are not included above.
          </T>
          {waiting.map((window) => {
            const open = new Date(window.assignment_deadline) > now;
            return (
              <View key={window.source_date} style={{ gap: 6, marginTop: 12 }}>
                <T variant="label">{prettyDate(window.source_date, 'd MMM yyyy')}</T>
                <T variant="caption" color={colors.textMuted}>
                  {open
                    ? `Choose by ${timestamp(window.assignment_deadline, timezone)}`
                    : 'Assignment window has closed; awaiting system update.'}
                </T>
                {open ? (
                  <Button
                    label="Assign dare in Duel"
                    variant="secondary"
                    onPress={() => router.push('/(tabs)/duel')}
                  />
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}
      <View style={layout.wrap}>
        {(['pending', 'done', 'expired', 'all'] as const).map((value) => (
          <Button
            key={value}
            label={`${filterLabels[value]} (${counts[value]})`}
            variant={filter === value ? 'primary' : 'secondary'}
            style={{ minWidth: '46%', flexGrow: 1 }}
            onPress={() => setFilter(value)}
          />
        ))}
      </View>
      {visible.length ? (
        visible.map((dare) => (
          <PartnerDareCard
            key={dare.id}
            dare={dare}
            viewerId={viewerId}
            localDate={localDate}
            timezone={timezone}
            category={cards.find((card) => card.id === dare.card_id)?.category}
          />
        ))
      ) : (
        <EmptyState
          icon={filter === 'done' ? 'check' : 'dares'}
          title={
            filter === 'pending'
              ? 'Your partner has no pending dares.'
              : filter === 'done'
                ? 'No completed dares yet.'
                : filter === 'expired'
                  ? 'No expired dares.'
                  : 'Your partner is all caught up!'
          }
        />
      )}
    </View>
  );
}
