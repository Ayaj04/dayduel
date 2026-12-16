import { useState } from 'react';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { usePartnerState } from '../../src/hooks/usePartnerState';
import { useSummaries, useCards } from '../../src/hooks/useData';
import { useProfile } from '../../src/hooks/useProfile';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { givePartnerDare } from '../../src/api/penalties';
import { proposePersonalDare } from '../../src/api/dayduel2';
import { useDayDuel2 } from '../../src/hooks/useDayDuel2';
import { Field } from '../../src/components/ui';
import { keys, queryClient } from '../../src/lib/query';
import { weekStart, today, shiftDate, prettyDate } from '../../src/lib/dates';
import { weeklyPoints, streak, goalPercent } from '../../src/lib/scoring';
import { Screen, Heading, Card, T, ErrorState, Loading, layout } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { PartnerWidget } from '../../src/components/PartnerWidget';
import { DuelBar } from '../../src/components/DuelBar';
import { DayBars } from '../../src/components/DayBars';
import { StatChip } from '../../src/components/StatChip';
import { Sheet } from '../../src/components/Sheet';
import { hasCharacterAvatar } from '../../src/avatars/catalog';
import { CharacterSticker } from '../../src/components/CharacterSticker';
import { colors } from '../../src/theme/tokens';
import { Icon } from '../../src/components/Icon';
export default function Duel() {
  const [offset, setOffset] = useState(0),
    [givingDate, setGivingDate] = useState<string | null>(null),
    [selectedDate, setSelectedDate] = useState(today()),
    [personalTitle, setPersonalTitle] = useState(''),
    [personalDescription, setPersonalDescription] = useState(''),
    [selectedCard, setSelectedCard] = useState<string | null>(null),
    [assignmentFilter, setAssignmentFilter] = useState<'all' | 'mine' | 'partner' | 'system'>(
      'all',
    ),
    v2 = useDayDuel2(),
    partner = usePartnerState(),
    mine = useSummaries(),
    profile = useProfile(),
    cards = useCards(),
    id = useUserId(),
    action = useAction();
  const start = shiftDate(weekStart(today()), offset * 7),
    end = shiftDate(start, 6);
  const myPoints = weeklyPoints(mine.data ?? [], start),
    theirPoints = weeklyPoints(partner.summaries ?? [], start),
    difference = myPoints - theirPoints;
  const myWeek = (mine.data ?? []).filter((s) => s.summary_date >= start && s.summary_date <= end),
    theirWeek = (partner.summaries ?? []).filter(
      (s) => s.summary_date >= start && s.summary_date <= end,
    );
  const assignable = (partner.windows ?? []).filter(
    (window) =>
      window.status === 'awaiting_partner_assignment' &&
      new Date(window.assignment_deadline).getTime() > Date.now(),
  );
  const partnerDay = (partner.summaries ?? []).find((s) => s.summary_date === selectedDate);
  const givingWindow = (partner.windows ?? []).find((w) => w.source_date === givingDate);
  const givingSummary = (partner.summaries ?? []).find((s) => s.summary_date === givingDate);
  if (profile.data && !profile.data.partner_space_enabled) return <Redirect href="/(tabs)/today" />;
  return (
    <Screen>
      <Heading title="The weekly duel" subtitle="Two players. Seven days. Make them count." />
      <View style={layout.between}>
        <Button
          label="Previous"
          accessibilityLabel="Previous week"
          icon="back"
          variant="ghost"
          disabled={offset <= -8}
          onPress={() => setOffset(offset - 1)}
        />
        <T variant="label">
          {prettyDate(start)} – {prettyDate(end)}
        </T>
        <Button
          label="Next"
          accessibilityLabel="Next week"
          icon="next"
          variant="ghost"
          disabled={offset >= 0}
          onPress={() => setOffset(offset + 1)}
        />
      </View>
      {partner.state !== 'visible' ? (
        <PartnerWidget />
      ) : mine.isPending || partner.loading ? (
        <Loading label="Loading this week’s duel…" />
      ) : mine.error || partner.error ? (
        <ErrorState
          retry={() => {
            void mine.refetch();
            partner.retry();
          }}
        />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.surfaceHigh, borderColor: colors.success }}>
            <T
              variant="caption"
              color={colors.success}
              style={{ letterSpacing: 1.6, fontWeight: '700' }}
            >
              THIS WEEK'S MATCH
            </T>
            <View style={layout.between}>
              <View style={{ alignItems: 'center', flex: 1, gap: 8 }}>
                {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
                  <CharacterSticker
                    pose={difference >= 0 ? 'sportsWin' : 'focused'}
                    size={72}
                    avatar={profile.data.avatar_emoji}
                  />
                ) : null}
                <T variant="label">You</T>
                <T variant="display" color={colors.success}>
                  {myPoints}
                </T>
              </View>
              <T color={colors.textMuted}>VS</T>
              <View style={{ alignItems: 'center', flex: 1, gap: 8 }}>
                {hasCharacterAvatar(partner.profile?.avatar_emoji) ? (
                  <CharacterSticker
                    pose={difference <= 0 ? 'sportsWin' : 'focused'}
                    size={72}
                    avatar={partner.profile.avatar_emoji}
                  />
                ) : null}
                <T variant="label">{partner.profile?.display_name}</T>
                <T variant="display" color={colors.primaryLight}>
                  {theirPoints}
                </T>
              </View>
            </View>
            <DuelBar mine={myPoints} theirs={theirPoints} />
            <T
              variant="h2"
              style={{ textAlign: 'center' }}
              color={difference >= 0 ? colors.success : colors.primaryLight}
            >
              {difference === 0
                ? 'Draw. The next move is yours.'
                : difference > 0
                  ? `✨ You lead by ${difference}`
                  : `Partner leads by ${-difference}`}
            </T>
            <T variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
              Finalized points · up to 735 this week
            </T>
          </Card>
          {hasCharacterAvatar(profile.data?.avatar_emoji) ||
          hasCharacterAvatar(partner.profile?.avatar_emoji) ? (
            <Card>
              <View style={layout.row}>
                <CharacterSticker
                  pose="teamPartner"
                  size={90}
                  avatar={
                    hasCharacterAvatar(profile.data?.avatar_emoji)
                      ? profile.data.avatar_emoji
                      : hasCharacterAvatar(partner.profile?.avatar_emoji)
                        ? partner.profile.avatar_emoji
                        : null
                  }
                />
                <T style={{ flex: 1 }}>Better together, even when you compete.</T>
              </View>
            </Card>
          ) : null}
          <Card>
            <T variant="h2">Weekly performance</T>
            {[
              [
                'Average final score',
                `${myWeek.filter((s) => s.is_closed).length ? Math.round(myPoints / myWeek.filter((s) => s.is_closed).length) : 0} / ${theirWeek.filter((s) => s.is_closed).length ? Math.round(theirPoints / theirWeek.filter((s) => s.is_closed).length) : 0}`,
              ],
              [
                'Perfect days',
                `${myWeek.filter((s) => s.is_closed && (s.base_score ?? s.points) === 100).length} / ${theirWeek.filter((s) => s.is_closed && (s.base_score ?? s.points) === 100).length}`,
              ],
              [
                'Bonus XP',
                `${myWeek.reduce((n, s) => n + (s.is_closed ? (s.reward_points ?? 0) : 0), 0)} / ${theirWeek.reduce((n, s) => n + (s.is_closed ? (s.reward_points ?? 0) : 0), 0)}`,
              ],
              ['Goal completion', `${goalPercent(myWeek)}% / ${goalPercent(theirWeek)}%`],
            ].map(([label, value]) => (
              <View key={label} style={layout.between}>
                <T color={colors.textMuted}>{label}</T>
                <T variant="label">{value}</T>
              </View>
            ))}
            <T variant="caption" color={colors.textMuted}>
              Today’s open score is provisional and excluded from the weekly total.
            </T>
          </Card>
          <Card>
            <T variant="h2">Partner goals</T>
            <T color={colors.textMuted}>
              Goal names and aggregate progress shared with your active partner. Individual entries
              and notes stay private.
            </T>
            <View style={layout.wrap}>
              {(partner.summaries ?? []).slice(0, 7).map((day) => (
                <Button
                  key={day.summary_date}
                  label={prettyDate(day.summary_date, 'd MMM')}
                  variant={selectedDate === day.summary_date ? 'primary' : 'secondary'}
                  onPress={() => setSelectedDate(day.summary_date)}
                />
              ))}
            </View>
            {partnerDay ? (
              <>
                <T variant="label">
                  {partnerDay.is_closed ? 'Final' : 'In progress'} · {partnerDay.points} points ·{' '}
                  {partnerDay.goals_met}/{partnerDay.goals_total} goals ·{' '}
                  {partnerDay.goals_total
                    ? Math.round((100 * partnerDay.goals_met) / partnerDay.goals_total)
                    : 0}
                  % complete
                </T>
                {partnerDay.breakdown.map((goal) => (
                  <View key={goal.activity_id} style={{ gap: 2 }}>
                    <View style={layout.row}>
                      <Icon name={goal.category} size={18} color={colors.primaryLight} />
                      <T variant="label">{goal.name}</T>
                    </View>
                    <T variant="caption" color={goal.met ? colors.success : colors.textMuted}>
                      {goal.value} / {goal.target} {goal.unit} ·{' '}
                      {goal.progress_percent ?? (goal.met ? 100 : 0)}% ·{' '}
                      {(goal.status ?? (goal.met ? 'completed' : 'in progress')).replaceAll(
                        '_',
                        ' ',
                      )}
                    </T>
                  </View>
                ))}
              </>
            ) : (
              <T color={colors.textMuted}>No shared goal summary for this day yet.</T>
            )}
          </Card>
          {assignable.length ? (
            <Card>
              <T variant="h2">Choose your partner’s dare</T>
              <T color={colors.textMuted}>
                Choose one for each incomplete day before the deadline. The system will choose if
                the window expires.
              </T>
              {assignable.map((window) => (
                <View key={window.source_date} style={layout.between}>
                  <View style={{ flex: 1 }}>
                    <T>
                      {prettyDate(window.source_date)} ·{' '}
                      {((partner.summaries ?? []).find((s) => s.summary_date === window.source_date)
                        ?.goals_total ?? 0) -
                        ((partner.summaries ?? []).find(
                          (s) => s.summary_date === window.source_date,
                        )?.goals_met ?? 0)}{' '}
                      goals incomplete
                    </T>
                    <T variant="caption" color={colors.textMuted}>
                      Choose by {new Date(window.assignment_deadline).toLocaleString()}
                    </T>
                  </View>
                  <Button
                    label="Give dare"
                    variant="secondary"
                    onPress={() => {
                      setSelectedCard(null);
                      setGivingDate(window.source_date);
                    }}
                  />
                </View>
              ))}
            </Card>
          ) : null}
          <Card>
            <View style={layout.between}>
              <T variant="h2">Day by day</T>
              <T variant="caption">
                <T color={colors.success}>● You</T> <T color={colors.primaryLight}>● Partner</T>
              </T>
            </View>
            <DayBars start={start} mine={myWeek} theirs={theirWeek} />
          </Card>
          <Card>
            <View style={layout.between}>
              <T variant="label">This week</T>
              <T variant="caption" color={colors.textMuted}>
                You / Partner
              </T>
            </View>
            {[
              [
                'Current streak',
                `${streak(mine.data ?? [], today())} / ${streak(partner.summaries ?? [], today())}`,
              ],
              [
                'Days won',
                `${myWeek.filter((s) => s.day_status === 'won').length} / ${theirWeek.filter((s) => s.day_status === 'won').length}`,
              ],
              ['Goals met', `${goalPercent(myWeek)}% / ${goalPercent(theirWeek)}%`],
            ].map(([label, value]) => (
              <View key={label} style={layout.between}>
                <T color={colors.textMuted}>{label}</T>
                <T variant="label">{value}</T>
              </View>
            ))}
          </Card>
          <T variant="h2">Last four weeks</T>
          <View style={layout.wrap}>
            {[4, 3, 2, 1].map((weeks) => {
              const date = shiftDate(weekStart(today()), -weeks * 7),
                a = weeklyPoints(mine.data ?? [], date),
                b = weeklyPoints(partner.summaries ?? [], date);
              return (
                <StatChip
                  key={date}
                  label={`${prettyDate(date)} · ${a > b ? 'W' : a < b ? 'L' : 'D'}`}
                  color={a > b ? colors.success : a < b ? colors.danger : colors.textMuted}
                />
              );
            })}
          </View>
          {partner.penalties?.some((p) => p.status === 'pending') ? (
            <Card>
              <T variant="h2">Partner’s pending dares</T>
              {partner.penalties
                .filter((p) => p.status === 'pending')
                .map((p) => (
                  <View key={p.id}>
                    <T>{p.title}</T>
                    <T
                      variant="caption"
                      color={p.due_date < today() ? colors.danger : colors.textMuted}
                    >
                      Due {prettyDate(p.due_date)}
                    </T>
                  </View>
                ))}
            </Card>
          ) : null}
        </>
      )}
      <Sheet
        title="Give your partner a dare"
        visible={!!givingDate}
        onClose={() => setGivingDate(null)}
      >
        <T color={colors.textMuted}>
          Choose one eligible card for {givingDate ? prettyDate(givingDate) : 'this day'}.
        </T>
        {givingWindow ? (
          <T variant="caption" color={colors.textMuted}>
            Recipient: {partner.profile?.display_name} · Assign by{' '}
            {new Date(givingWindow.assignment_deadline).toLocaleString()}
          </T>
        ) : null}
        {givingSummary?.breakdown
          .filter((goal) => !goal.met)
          .map((goal) => (
            <T key={goal.activity_id} variant="caption" color={colors.textMuted}>
              Incomplete: {goal.name}
            </T>
          ))}
        <View style={layout.wrap}>
          {(['all', 'mine', 'partner', 'system'] as const).map((filter) => (
            <Button
              key={filter}
              label={
                filter === 'all'
                  ? 'All'
                  : filter === 'mine'
                    ? 'Mine'
                    : filter === 'partner'
                      ? 'Partner’s'
                      : 'System'
              }
              variant={assignmentFilter === filter ? 'primary' : 'secondary'}
              onPress={() => setAssignmentFilter(filter)}
            />
          ))}
        </View>
        {cards.isPending ? (
          <Loading />
        ) : cards.error ? (
          <ErrorState
            retry={() => {
              void cards.refetch();
            }}
          />
        ) : (
          cards.data
            ?.filter((card) => card.is_system || card.shared_with_partner)
            .filter(
              (card) =>
                assignmentFilter === 'all' ||
                (assignmentFilter === 'mine' && card.created_by === id) ||
                (assignmentFilter === 'partner' && !card.is_system && card.created_by !== id) ||
                (assignmentFilter === 'system' && card.is_system),
            )
            .map((card) => (
              <Button
                key={card.id}
                label={`${card.title} · ${card.is_system ? 'System' : card.created_by === id ? 'Yours' : 'Partner’s'}`}
                variant={selectedCard === card.id ? 'primary' : 'secondary'}
                onPress={() => setSelectedCard(card.id)}
              />
            ))
        )}
        {selectedCard ? (
          <>
            <T color={colors.textMuted}>
              {cards.data?.find((card) => card.id === selectedCard)?.description ??
                'A friendly challenge.'}
            </T>
            <Button
              label="Confirm and assign dare"
              loading={action.busy}
              onPress={() => {
                if (!givingDate) return;
                void action.run(async () => {
                  await givePartnerDare(givingDate, selectedCard);
                  await queryClient.invalidateQueries({ queryKey: keys.partner(id) });
                  setGivingDate(null);
                  setSelectedCard(null);
                }, 'Dare sent to your partner.');
              }}
            />
          </>
        ) : null}
        {v2.availableTokens.length && givingDate ? (
          <>
            <T variant="h2">Use a Choice Token</T>
            <T color={colors.textMuted}>
              Propose a personal dare. Your partner can accept or decline it. A declined proposal
              returns your token.
            </T>
            <Field
              label="Personal dare"
              value={personalTitle}
              onChangeText={setPersonalTitle}
              maxLength={100}
            />
            <Field
              label="Description"
              value={personalDescription}
              onChangeText={setPersonalDescription}
              maxLength={500}
              multiline
            />
            <Button
              label="Send proposal"
              variant="secondary"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  const token = v2.availableTokens[0];
                  if (!token) return;
                  await proposePersonalDare(
                    givingDate,
                    token.id,
                    personalTitle,
                    personalDescription,
                  );
                  await Promise.all([
                    queryClient.invalidateQueries({ queryKey: keys.partner(id) }),
                    queryClient.invalidateQueries({ queryKey: keys.tokens(id) }),
                  ]);
                  setGivingDate(null);
                  setPersonalTitle('');
                  setPersonalDescription('');
                }, 'Proposal sent for your partner’s approval.');
              }}
            />
          </>
        ) : null}
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
    </Screen>
  );
}
