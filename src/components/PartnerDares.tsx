import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { usePartnerState } from '../hooks/usePartnerState';
import { useUserId } from '../hooks/useSession';
import { useAction } from '../hooks/useAction';
import { giveExtraPartnerDare } from '../api/penalties';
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
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { ProfilePortrait } from './ProfilePortrait';
import { Card, EmptyState, ErrorState, Loading, T, layout } from './ui';

const filterLabels: Record<PartnerDareFilter, string> = {
  pending: 'Pending',
  done: 'Completed',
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
  if (dare.assignment_source === 'partner_extra')
    return dare.assigned_by === viewerId
      ? 'Extra dare assigned by you'
      : 'Extra dare from a partner';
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
  const statusColor = status === 'done' ? colors.success : colors.warning;
  const remaining = calendarDaysRemaining(dare.due_date, localDate);
  const dueLabel =
    status === 'pending'
      ? remaining < 0
        ? `Overdue by ${-remaining} day${remaining === -1 ? '' : 's'} · still pending`
        : remaining === 0
          ? 'Due today'
          : `Due in ${remaining} day${remaining === 1 ? '' : 's'}`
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
        <View style={{ gap: 4 }}>
          <T variant="caption" color={statusColor}>
            {dueLabel}
          </T>
          <T variant="caption" color={colors.textMuted} style={{ textAlign: 'right' }}>
            Target {prettyDate(dare.due_date, 'd MMM yyyy')}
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
            {dare.source_date && dare.assignment_source !== 'partner_extra' ? (
              <T variant="caption" color={colors.textMuted}>
                Incomplete day: {prettyDate(dare.source_date, 'd MMM yyyy')}
              </T>
            ) : null}
            <T variant="caption" color={colors.textMuted}>
              Target date: {prettyDate(dare.due_date, 'd MMM yyyy')} in your partner’s time zone.
              The dare stays pending until completed.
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

export function PartnerDares({
  cards = [],
  cardsLoading = false,
  cardsError = false,
  retryCards,
  active = true,
}: {
  cards?: PenaltyCard[];
  cardsLoading?: boolean;
  cardsError?: boolean;
  retryCards: () => void;
  active?: boolean;
}) {
  const viewerId = useUserId();
  const partner = usePartnerState({ active, includeSummaries: false });
  const [filter, setFilter] = useState<PartnerDareFilter>('pending');
  const [extraOpen, setExtraOpen] = useState(false);
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const action = useAction();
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
  ] as const;
  const extraCards = cards.filter(
    (card) =>
      (card.is_system ||
        (card.shared_with_partner &&
          (card.created_by === viewerId || card.created_by === partner.partnerId))) &&
      !dares.some(
        (dare) =>
          dare.status === 'pending' &&
          (dare.card_id === card.id ||
            dare.title.trim().toLowerCase() === card.title.trim().toLowerCase()),
      ),
  );
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <View style={layout.row}>
          <ProfilePortrait profile={profile} size={60} />
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="h2">{profile.display_name}</T>
            <T variant="caption" color={colors.textMuted}>
              Partner’s assigned dares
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
      <Button label="Give an extra dare" onPress={() => setExtraOpen(true)} />
      <Sheet
        title="Give an extra dare"
        visible={extraOpen}
        onClose={() => {
          setExtraOpen(false);
          setSelectedCard(null);
        }}
      >
        <T color={colors.textMuted}>
          Choose a shared dare. Your partner can have any number of pending dares, and each stays
          pending until completed.
        </T>
        {cardsLoading ? <Loading label="Loading shared dares..." /> : null}
        {cardsError ? (
          <ErrorState message="Could not load shared dares." retry={retryCards} />
        ) : null}
        {!cardsLoading && !cardsError
          ? extraCards.map((card) => (
              <Button
                key={card.id}
                label={card.title}
                variant={selectedCard === card.id ? 'primary' : 'secondary'}
                onPress={() => setSelectedCard(card.id)}
              />
            ))
          : null}
        {!cardsLoading && !cardsError && !extraCards.length ? (
          <T color={colors.textMuted}>
            All available dares are already pending. Add a new shared dare in the Card Pool, or wait
            until one is completed.
          </T>
        ) : null}
        {selectedCard ? (
          <Button
            label="Confirm extra dare"
            loading={action.busy}
            onPress={() => {
              void action.run(async () => {
                await giveExtraPartnerDare(selectedCard);
                await queryClient.invalidateQueries({ queryKey: keys.partner(viewerId) });
                setExtraOpen(false);
                setSelectedCard(null);
              }, 'Extra dare sent to your partner.');
            }}
          />
        ) : null}
      </Sheet>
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
        {(['pending', 'done', 'all'] as const).map((value) => (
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
                : 'Your partner is all caught up!'
          }
        />
      )}
    </View>
  );
}
